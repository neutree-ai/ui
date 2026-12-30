import { describe, expect, it } from "vitest";
import {
  makeGpuDevice,
  makeNodeResources,
  makeResourceInfo,
} from "@/foundation/testing/resource-builders";
import type {
  ClusterNodeSpec,
  NodeResourceStatus,
} from "@/foundation/types/resource-types";
import { bareKubernetesCluster } from "../testing/visual-fixtures";
import type { Cluster } from "../types";
import {
  buildSchedulingPatch,
  cordonedDeviceCount,
  cordonRows,
  deviceCordon,
  hasSchedulingConfigChanged,
  missingCordonNodes,
  nodeDeviceCordons,
  nodeScheduling,
  type SchedulingChange,
} from "./device-cordon";

function makeCluster(
  nodes: ClusterNodeSpec[],
  resources: Record<string, NodeResourceStatus> = {},
): Cluster {
  return {
    ...bareKubernetesCluster,
    spec: {
      ...bareKubernetesCluster.spec,
      version: "v1.4.0",
      accelerator_virtualization: { enabled: true },
      nodes,
    },
    status: {
      version: "v1.4.0",
      image: null,
      dashboard_url: null,
      resource_info: {
        allocatable: null,
        available: null,
        node_resources: resources,
      },
    },
  };
}

const disableNode: SchedulingChange = { kind: "node", action: "disable" };
const clearDevices: SchedulingChange = {
  kind: "devices",
  cordonedDeviceIDs: [],
};

describe("scheduling changes", () => {
  it("keeps node and device restrictions independent", () => {
    const devices = [{ name: "worker", cordon_devices: ["GPU-a"] }];
    const before = makeCluster(devices);
    const disabled = makeCluster([{ ...devices[0], disable: true }]);
    expect(
      buildSchedulingPatch(before, "worker", disableNode).values.spec.nodes,
    ).toEqual(disabled.spec.nodes);
    expect(
      hasSchedulingConfigChanged(before, disabled, "worker", disableNode),
    ).toBe(true);
    expect(
      hasSchedulingConfigChanged(before, disabled, "worker", clearDevices),
    ).toBe(false);
    expect(
      buildSchedulingPatch(disabled, "worker", {
        kind: "node",
        action: "resume",
      }).values.spec.nodes,
    ).toEqual(devices);
    expect(
      buildSchedulingPatch(disabled, "worker", clearDevices).values.spec.nodes,
    ).toEqual([{ name: "worker", disable: true, cordon_devices: [] }]);
  });

  it("keeps other GPU edits but detects conflicting single and bulk edits", () => {
    const before = makeCluster([{ name: "worker", cordon_devices: ["GPU-a"] }]);
    const latest = makeCluster([
      { name: "worker", cordon_devices: ["GPU-a", "GPU-b"] },
    ]);
    const disable: SchedulingChange = {
      kind: "device",
      deviceID: "GPU-b",
      disable: true,
    };
    const resume: SchedulingChange = {
      kind: "device",
      deviceID: "GPU-a",
      disable: false,
    };
    expect(
      buildSchedulingPatch(before, "worker", disable).values.spec.nodes,
    ).toEqual(latest.spec.nodes);
    expect(hasSchedulingConfigChanged(before, latest, "worker", resume)).toBe(
      false,
    );
    expect(hasSchedulingConfigChanged(before, latest, "worker", disable)).toBe(
      true,
    );
    expect(
      hasSchedulingConfigChanged(before, latest, "worker", clearDevices),
    ).toBe(true);
    expect(
      hasSchedulingConfigChanged(before, latest, "worker", disableNode),
    ).toBe(false);
    expect(
      buildSchedulingPatch(latest, "worker", resume).values.spec.nodes,
    ).toEqual([{ name: "worker", cordon_devices: ["GPU-b"] }]);
  });

  it("clears the last policy without overwriting router settings or masked credentials", () => {
    const cluster = makeCluster([
      { name: "worker", cordon_devices: ["GPU-a"] },
    ]);
    cluster.spec.config = {
      kubernetes_config: { kubeconfig: "", router: { replicas: 2 } },
    };
    const { url, values } = buildSchedulingPatch(
      cluster,
      "worker",
      clearDevices,
    );
    expect(values.spec.nodes).toEqual([]);
    expect(values.spec.config.kubernetes_config).toEqual({
      router: { replicas: 2 },
    });
    expect(
      new URLSearchParams(url.split("?")[1]).get("metadata->>update_timestamp"),
    ).toBe(`eq.${cluster.metadata.update_timestamp}`);
  });

  it("withdraws a missing node's request without touching other nodes", () => {
    const other = { name: "other", cordon_devices: ["GPU-b"] };
    const cluster = makeCluster([other, { name: "removed", disable: true }]);
    expect(nodeScheduling(cluster, "removed").action).toBe("withdraw");
    expect(
      buildSchedulingPatch(cluster, "removed", {
        kind: "node",
        action: "withdraw",
      }).values.spec.nodes,
    ).toEqual([other]);
  });
});

describe("node scheduling", () => {
  it.each([
    [false, undefined, "disable", false],
    [true, false, "withdraw", true],
    [true, true, "resume", true],
    [false, true, undefined, true],
  ] as const)(
    "requested disable %s, observed %s",
    (disable, unschedulable, action, excludedFromPlacement) => {
      const cluster = makeCluster(
        disable ? [{ name: "worker", disable }] : [],
        {
          worker: makeNodeResources({ unschedulable }),
        },
      );
      expect(nodeScheduling(cluster, "worker")).toMatchObject({
        action,
        excludedFromPlacement,
      });
    },
  );
});

describe("GPU scheduling", () => {
  it("allows new restrictions only on confirmed schedulable GPUs and keeps missing requests removable", () => {
    const restoring = makeGpuDevice("GPU-b", null, { unschedulable: true });
    const cluster = makeCluster(
      [
        { name: "lost", cordon_devices: ["GPU-x"] },
        { name: "empty", cordon_devices: ["GPU-y"] },
        { name: "worker", cordon_devices: ["GPU-missing"] },
      ],
      {
        empty: makeNodeResources({ devices: [] }),
        unmanaged: makeNodeResources({
          allocatable: makeResourceInfo(8, 16, { "Tesla-T4": 1 }),
          devices: [makeGpuDevice("GPU-c")],
        }),
        worker: makeNodeResources({
          allocatable: makeResourceInfo(8, 16, { "Tesla-T4": 2 }),
          devices: [
            makeGpuDevice("GPU-a", null, { unschedulable: false }),
            restoring,
          ],
        }),
      },
    );
    const catalog = {
      nvidia_gpu: {
        device_cordon: {
          cluster_types: ["kubernetes"],
          min_cluster_version: "1.3.1-0",
          requires: ["accelerator_virtualization"],
        },
      },
    };
    const { editableDeviceIDs } = nodeDeviceCordons(cluster, "worker", catalog);
    expect(editableDeviceIDs).toEqual(
      expect.arrayContaining(["GPU-a", "GPU-missing"]),
    );
    expect(
      deviceCordon(restoring, ["GPU-missing"], editableDeviceIDs),
    ).toMatchObject({ state: "applying", editable: false });
    expect(cordonRows(cluster, "worker").at(-1)).toEqual({
      uuid: "GPU-missing",
      gpu: null,
      state: "unknown",
    });
    expect(
      nodeDeviceCordons(cluster, "unmanaged", catalog).editableDeviceIDs,
    ).toEqual([]);
    expect(nodeDeviceCordons(cluster, "empty").editableDeviceIDs).toEqual([
      "GPU-y",
    ]);
    expect(missingCordonNodes(cluster)).toEqual(["lost"]);
  });

  it("counts blocked cards only for the displayed GPU product", () => {
    const devices = [
      makeGpuDevice("GPU-a", null, { unschedulable: true }),
      makeGpuDevice("GPU-b", null, { unschedulable: false }),
      makeGpuDevice("GPU-c", null, {
        product: "Tesla-A10",
        unschedulable: true,
      }),
    ];
    expect(cordonedDeviceCount(devices, "Tesla-T4")).toBe(1);
  });
});
