import { getNodeSpec } from "@/foundation/accelerator/device-resource-utils";
import { isValidNodeLabelPart } from "@/foundation/type/node-labels";
import type { Cluster } from "../types";
import { buildNodePolicyUpdate } from "./node-policy";

type LabelDraft = { key: string; value: string };

export function getNodeLabelState(cluster: Cluster, nodeName: string) {
  const policy = getNodeSpec(cluster.spec.nodes, nodeName);
  const desiredLabels = policy?.labels ?? {};
  const node = cluster.status?.resource_info?.node_resources?.[nodeName];
  const observedLabels = node?.labels;
  return {
    desiredLabels,
    present: Boolean(node),
    editable:
      cluster.spec.type === "kubernetes" &&
      !cluster.metadata.deletion_timestamp &&
      Boolean(node || policy),
    pending:
      observedLabels != null && !sameLabels(desiredLabels, observedLabels),
  };
}

export function validateNodeLabels(draftLabels: LabelDraft[]) {
  const keys = new Set<string>();
  for (const { key, value } of draftLabels) {
    if (!isValidNodeLabelPart(key)) return "clusters.nodeLabels.invalidKey";
    if (value !== "" && !isValidNodeLabelPart(value))
      return "clusters.nodeLabels.invalidValue";
    if (keys.has(key)) return "clusters.nodeLabels.duplicate";
    keys.add(key);
  }
  return null;
}

export function sameLabels(
  left: Record<string, string>,
  right: Record<string, string>,
) {
  return (
    Object.keys(left).length === Object.keys(right).length &&
    Object.entries(left).every(
      ([key, value]) => Object.hasOwn(right, key) && right[key] === value,
    )
  );
}

export function buildNodeLabelUpdate(
  originalCluster: Cluster,
  latestCluster: Cluster,
  nodeName: string,
  draftLabels: LabelDraft[],
) {
  const originalLabels =
    getNodeSpec(originalCluster.spec.nodes, nodeName)?.labels ?? {};
  const labelState = getNodeLabelState(latestCluster, nodeName);
  if (
    originalCluster.id !== latestCluster.id ||
    originalCluster.metadata.workspace !== latestCluster.metadata.workspace ||
    !labelState.editable ||
    !latestCluster.metadata.update_timestamp ||
    (!labelState.present && draftLabels.length > 0) ||
    !sameLabels(originalLabels, labelState.desiredLabels) ||
    validateNodeLabels(draftLabels)
  )
    return null;
  const labels = Object.fromEntries(
    draftLabels.map((label) => [label.key, label.value]),
  );
  return buildNodePolicyUpdate(latestCluster, nodeName, { labels });
}

export function missingNodesWithLabelPolicies(cluster: Cluster) {
  const nodes = cluster.status?.resource_info?.node_resources;
  return (cluster.spec.nodes ?? [])
    .filter(
      (policy) =>
        Object.keys(policy.labels ?? {}).length > 0 && !nodes?.[policy.name],
    )
    .map((policy) => policy.name);
}
