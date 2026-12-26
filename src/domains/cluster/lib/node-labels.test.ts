import { describe, expect, it } from "vitest";
import { kubernetesCluster } from "@/domains/cluster/testing/visual-fixtures";
import { nodePolicyUpdate } from "./device-cordon";
import {
  managedNodeLabels,
  nodeLabelUpdate,
  validateNodeLabels,
} from "./node-labels";

function sample() {
  const cluster = structuredClone(kubernetesCluster);
  cluster.spec.nodes = [{ name: "worker", labels: { "neutree.ai/team": "a" } }];
  if (!cluster.status) throw new Error("Expected cluster status");
  cluster.status.resource_info = {
    reserved_node_labels: ["neutree.ai/system"],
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
    const cluster = sample();
    const latest = structuredClone(cluster);
    latest.spec.nodes = [
      { ...cluster.spec.nodes![0], disable: true, cordon_devices: ["GPU-a"] },
    ];
    const cleared = nodeLabelUpdate(cluster, latest, "worker", []);
    expect(cleared?.values.spec.nodes).toEqual([
      {
        name: "worker",
        disable: true,
        cordon_devices: ["GPU-a"],
      },
    ]);
    const restored = nodePolicyUpdate(latest, "worker", { disable: false });
    const final = nodePolicyUpdate(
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
    const cluster = sample();
    const current = managedNodeLabels(cluster, "worker");
    expect(current.pending).toBe(false);
    cluster.spec.nodes = [];
    expect(managedNodeLabels(cluster, "worker").pending).toBe(true);
    expect(
      validateNodeLabels([{ key: "neutree.ai/team", value: "b" }], current),
    ).toBeNull();
    expect(
      validateNodeLabels(
        [{ key: "neutree.ai/system", value: "true" }],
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
      labels: { "neutree.ai/rack": "west" },
    });
    const update = nodeLabelUpdate(original, latest, "worker", []);
    expect(update?.values.spec.nodes).toEqual([latest.spec.nodes?.[1]]);
    expect(
      new URLSearchParams(update?.url.split("?")[1]).get(
        "metadata->>update_timestamp",
      ),
    ).toBe(`eq.${latest.metadata.update_timestamp}`);
    expect(latest.spec.nodes?.[0].labels).toEqual({ "neutree.ai/team": "a" });
  });
  it("rejects simultaneous edits and allows removing a missing node policy", () => {
    const original = sample();
    const latest = sample();
    latest.spec.nodes = [
      { name: "worker", labels: { "neutree.ai/team": "b" } },
    ];
    expect(nodeLabelUpdate(original, latest, "worker", [])).toBeNull();
    const missing = sample();
    missing.status!.resource_info!.node_resources = {};
    expect(
      nodeLabelUpdate(original, missing, "worker", [
        { key: "neutree.ai/team", value: "b" },
      ]),
    ).toBeNull();
    expect(
      nodeLabelUpdate(original, missing, "worker", [])?.values.spec.nodes,
    ).toEqual([]);
  });
});
