import { describe, expect, it } from "vitest";
import { kubernetesCluster } from "@/domains/cluster/testing/visual-fixtures";
import { cordonUpdate } from "./device-cordon";
import {
  managedNodeLabels,
  nodeLabelUpdate,
  validateNodeLabels,
} from "./node-labels";

function sample() {
  const cluster = structuredClone(kubernetesCluster);
  cluster.spec.nodes = [
    { name: "worker", uid: "one", labels: { "neutree.ai/team": "a" } },
  ];
  if (!cluster.status) throw new Error("Expected cluster status");
  cluster.status.resource_info = {
    allocatable: null,
    available: null,
    node_resources: {
      worker: {
        uid: "one",
        allocatable: null,
        available: null,
        labels: {
          "neutree.ai/team": "a",
          "neutree.ai/external": "mine",
          "kubernetes.io/hostname": "host",
        },
      },
    },
  };
  return cluster;
}

describe("managed node labels", () => {
  it("keeps labels when restoring scheduling and keeps cordons when clearing labels", () => {
    const cluster = sample();
    const latest = structuredClone(cluster);
    latest.spec.nodes = [
      { ...cluster.spec.nodes![0], disable: true, cordon_devices: ["GPU-a"] },
    ];
    const cleared = nodeLabelUpdate(cluster, latest, "worker", []);
    expect(cleared?.values.spec.nodes).toEqual([
      {
        name: "worker",
        uid: "one",
        labels: {},
        disable: true,
        cordon_devices: ["GPU-a"],
      },
    ]);
    const restored = cordonUpdate(latest, "worker", false);
    const final = cordonUpdate(
      { ...latest, spec: restored.values.spec },
      "worker",
      [],
    );
    expect(final.values.spec.nodes).toEqual([
      {
        name: "worker",
        uid: "one",
        labels: { "neutree.ai/team": "a" },
        cordon_devices: [],
      },
    ]);
  });

  it("does not adopt labels discovered on the node, even with the same prefix", () => {
    const current = managedNodeLabels(sample(), "worker");
    expect(current.labels).toEqual({ "neutree.ai/team": "a" });
    expect(
      validateNodeLabels(
        [{ key: "neutree.ai/external", value: "mine" }],
        current,
      ),
    ).toBe("clusters.nodeLabels.external");
    expect(
      validateNodeLabels(
        [{ key: "neutree.ai/nvidia-vgpu-enabled", value: "true" }],
        current,
      ),
    ).toBe("clusters.nodeLabels.invalidKey");
    expect(
      validateNodeLabels([{ key: "neutree.ai/rack", value: "" }], current),
    ).toBeNull();
    expect(
      validateNodeLabels(
        [{ key: "kubernetes.io/hostname", value: "test" }],
        current,
      ),
    ).toBe("clusters.nodeLabels.invalidKey");
  });
  it("clears only the requested node and uses the latest cluster version", () => {
    const original = sample();
    const latest = sample();
    latest.metadata.update_timestamp = "2026-12-23T06:00:00+00:00";
    latest.spec.nodes?.push({
      name: "second",
      uid: "two",
      labels: { "neutree.ai/rack": "west" },
    });
    const update = nodeLabelUpdate(original, latest, "worker", []);
    expect(update?.values.spec.nodes).toEqual([
      { name: "worker", uid: "one", labels: {} },
      latest.spec.nodes?.[1],
    ]);
    expect(
      new URLSearchParams(update?.url.split("?")[1]).get(
        "metadata->>update_timestamp",
      ),
    ).toBe(`eq.${latest.metadata.update_timestamp}`);
    expect(latest.spec.nodes?.[0].labels).toEqual({ "neutree.ai/team": "a" });
  });
  it("rejects simultaneous edits and replacement nodes", () => {
    const original = sample();
    const latest = sample();
    latest.spec.nodes = [
      { name: "worker", uid: "one", labels: { "neutree.ai/team": "b" } },
    ];
    expect(nodeLabelUpdate(original, latest, "worker", [])).toBeNull();
    const current = managedNodeLabels(original, "worker");
    expect(
      validateNodeLabels([{ key: "neutree.ai/team", value: "a" }], {
        ...current,
        replaced: true,
      }),
    ).toBe("clusters.nodeLabels.replaced");
  });
});
