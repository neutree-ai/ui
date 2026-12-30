import { describe, expect, it } from "vitest";
import { kubernetesCluster } from "@/domains/cluster/testing/visual-fixtures";
import {
  buildNodeLabelUpdate,
  getNodeLabelState,
  validateNodeLabels,
} from "./node-labels";
import { buildNodePolicyUpdate } from "./node-policy";

function clusterWithNodeLabels() {
  const cluster = structuredClone(kubernetesCluster);
  cluster.spec.nodes = [{ name: "worker", labels: { team: "a" } }];
  if (!cluster.status) throw new Error("Expected cluster status");
  cluster.status.resource_info = {
    allocatable: null,
    available: null,
    node_resources: {
      worker: {
        allocatable: null,
        available: null,
        labels: { team: "a" },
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
    const cleared = buildNodeLabelUpdate(cluster, latest, "worker", []);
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
        labels: { team: "a" },
        cordon_devices: [],
      },
    ]);
  });

  it("compares desired labels with observed labels, not unknown inventory", () => {
    const cluster = clusterWithNodeLabels();
    expect(getNodeLabelState(cluster, "worker").pending).toBe(false);
    const node = cluster.status!.resource_info!.node_resources!.worker;
    node.labels = {};
    expect(getNodeLabelState(cluster, "worker").pending).toBe(true);
    delete node.labels;
    expect(getNodeLabelState(cluster, "worker").pending).toBe(false);
  });

  it.each([
    ["team", "nlp", null],
    ["rack.1", "", null],
    ["kubernetes.io/hostname", "host", "clusters.nodeLabels.invalidKey"],
    ["", "test", "clusters.nodeLabels.invalidKey"],
    ["team", "bad value", "clusters.nodeLabels.invalidValue"],
  ])("validates %s=%s", (key, value, expected) => {
    expect(validateNodeLabels([{ key, value }])).toBe(expected);
  });

  it("clears only the requested node and uses the latest cluster version", () => {
    const original = clusterWithNodeLabels();
    const latest = clusterWithNodeLabels();
    latest.metadata.update_timestamp = "2026-12-23T06:00:00+00:00";
    latest.spec.nodes?.push({
      name: "second",
      labels: { rack: "west" },
    });
    const update = buildNodeLabelUpdate(original, latest, "worker", []);
    expect(update?.values.spec.nodes).toEqual([latest.spec.nodes?.[1]]);
    expect(
      new URLSearchParams(update?.url.split("?")[1]).get(
        "metadata->>update_timestamp",
      ),
    ).toBe(`eq.${latest.metadata.update_timestamp}`);
    expect(latest.spec.nodes?.[0].labels).toEqual({ team: "a" });
  });
  it("rejects simultaneous edits and allows removing a missing node policy", () => {
    const original = clusterWithNodeLabels();
    const latest = clusterWithNodeLabels();
    latest.spec.nodes = [{ name: "worker", labels: { team: "b" } }];
    expect(buildNodeLabelUpdate(original, latest, "worker", [])).toBeNull();
    const missing = clusterWithNodeLabels();
    missing.status!.resource_info!.node_resources = {};
    expect(
      buildNodeLabelUpdate(original, missing, "worker", [
        { key: "team", value: "b" },
      ]),
    ).toBeNull();
    expect(
      buildNodeLabelUpdate(original, missing, "worker", [])?.values.spec.nodes,
    ).toEqual([]);
  });
});
