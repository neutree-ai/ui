import { describe, expect, it } from "vitest";
import { kubernetesCluster } from "@/domains/cluster/testing/visual-fixtures";
import {
  buildNodeLabelUpdate,
  getNodeLabelState,
  validateNodeLabels,
} from "./node-labels";
import { buildNodePolicyUpdate } from "./node-policy";

const reservedKeys = new Set(["neutree.ai/system"]);

function clusterWithNodeLabels() {
  const cluster = structuredClone(kubernetesCluster);
  cluster.spec.nodes = [{ name: "worker", labels: { "neutree.ai/team": "a" } }];
  if (!cluster.status) throw new Error("Expected cluster status");
  cluster.status.resource_info = {
    allocatable: null,
    available: null,
    node_resources: {
      worker: {
        allocatable: null,
        available: null,
        labels: {
          "neutree.ai/team": "a",
          "neutree.ai/system": "true",
          "kubernetes.io/hostname": "host",
        },
      },
    },
  };
  return cluster;
}

describe("managed node labels", () => {
  it("keeps labels when restoring scheduling and keeps cordons when clearing labels", () => {
    const cluster = clusterWithNodeLabels();
    const latest = structuredClone(cluster);
    latest.spec.nodes = [
      { ...cluster.spec.nodes![0], disable: true, cordon_devices: ["GPU-a"] },
    ];
    const cleared = buildNodeLabelUpdate(
      cluster,
      latest,
      "worker",
      [],
      reservedKeys,
    );
    expect(cleared?.values.spec.nodes).toEqual([
      {
        name: "worker",
        disable: true,
        cordon_devices: ["GPU-a"],
      },
    ]);
    const restored = buildNodePolicyUpdate(latest, "worker", {
      disable: false,
    });
    const final = buildNodePolicyUpdate(
      { ...latest, spec: restored.values.spec },
      "worker",
      { cordon_devices: [] },
    );
    expect(final.values.spec.nodes).toEqual([
      {
        name: "worker",
        labels: { "neutree.ai/team": "a" },
        cordon_devices: [],
      },
    ]);
  });

  it("compares the full custom namespace and respects reported system keys", () => {
    const cluster = clusterWithNodeLabels();
    const labelState = getNodeLabelState(cluster, "worker", reservedKeys);
    expect(labelState.pending).toBe(false);
    cluster.spec.nodes = [];
    expect(getNodeLabelState(cluster, "worker", reservedKeys).pending).toBe(
      true,
    );
    expect(
      validateNodeLabels([{ key: "neutree.ai/team", value: "b" }], labelState),
    ).toBeNull();
    expect(
      validateNodeLabels(
        [{ key: "neutree.ai/system", value: "true" }],
        labelState,
      ),
    ).toBe("clusters.nodeLabels.invalidKey");
    expect(
      validateNodeLabels([{ key: "neutree.ai/rack", value: "" }], labelState),
    ).toBeNull();
    expect(
      validateNodeLabels(
        [{ key: "kubernetes.io/hostname", value: "test" }],
        labelState,
      ),
    ).toBe("clusters.nodeLabels.invalidKey");
  });
  it("clears only the requested node and uses the latest cluster version", () => {
    const original = clusterWithNodeLabels();
    const latest = clusterWithNodeLabels();
    latest.metadata.update_timestamp = "2026-12-23T06:00:00+00:00";
    latest.spec.nodes?.push({
      name: "second",
      labels: { "neutree.ai/rack": "west" },
    });
    const update = buildNodeLabelUpdate(
      original,
      latest,
      "worker",
      [],
      reservedKeys,
    );
    expect(update?.values.spec.nodes).toEqual([latest.spec.nodes?.[1]]);
    expect(
      new URLSearchParams(update?.url.split("?")[1]).get(
        "metadata->>update_timestamp",
      ),
    ).toBe(`eq.${latest.metadata.update_timestamp}`);
    expect(latest.spec.nodes?.[0].labels).toEqual({ "neutree.ai/team": "a" });
  });
  it("rejects simultaneous edits and allows removing a missing node policy", () => {
    const original = clusterWithNodeLabels();
    const latest = clusterWithNodeLabels();
    latest.spec.nodes = [
      { name: "worker", labels: { "neutree.ai/team": "b" } },
    ];
    expect(
      buildNodeLabelUpdate(original, latest, "worker", [], reservedKeys),
    ).toBeNull();
    const missing = clusterWithNodeLabels();
    missing.status!.resource_info!.node_resources = {};
    expect(
      buildNodeLabelUpdate(
        original,
        missing,
        "worker",
        [{ key: "neutree.ai/team", value: "b" }],
        reservedKeys,
      ),
    ).toBeNull();
    expect(
      buildNodeLabelUpdate(original, missing, "worker", [], reservedKeys)
        ?.values.spec.nodes,
    ).toEqual([]);
  });
});
