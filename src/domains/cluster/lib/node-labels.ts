import type { Cluster } from "../types";
import { nodePolicyUpdate } from "./device-cordon";

export const labelPrefix = "neutree.ai/";
const validPart = /^[a-zA-Z0-9](?:[a-zA-Z0-9_.-]{0,61}[a-zA-Z0-9])?$/;
type LabelDraft = { key: string; value: string };

export function managedNodeLabels(cluster: Cluster, name: string) {
  const policy = cluster.spec.nodes?.find((node) => node.name === name);
  const labels = policy?.labels ?? {};
  const info = cluster.status?.resource_info;
  const node = info?.node_resources?.[name];
  const reserved = new Set(info?.reserved_node_labels);
  const actual = Object.fromEntries(
    Object.entries(node?.labels ?? {}).filter(
      ([key]) => key.startsWith(labelPrefix) && !reserved.has(key),
    ),
  );
  return {
    labels,
    reserved,
    present: Boolean(node),
    editable:
      cluster.spec.type === "kubernetes" &&
      !cluster.metadata.deletion_timestamp &&
      Boolean(node || policy),
    pending: Boolean(node) && !sameLabels(labels, actual),
  };
}

export function validateNodeLabels(
  rows: LabelDraft[],
  current: ReturnType<typeof managedNodeLabels>,
) {
  const keys = new Set<string>();
  for (const { key, value } of rows) {
    const suffix = key.slice(labelPrefix.length);
    if (
      !key.startsWith(labelPrefix) ||
      !validPart.test(suffix) ||
      current.reserved.has(key)
    )
      return "clusters.nodeLabels.invalidKey";
    if (value !== "" && !validPart.test(value))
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

export function nodeLabelUpdate(
  original: Cluster,
  latest: Cluster,
  name: string,
  rows: LabelDraft[],
) {
  const initial = managedNodeLabels(original, name);
  const current = managedNodeLabels(latest, name);
  if (
    original.id !== latest.id ||
    original.metadata.workspace !== latest.metadata.workspace ||
    !current.editable ||
    !latest.metadata.update_timestamp ||
    (!current.present && rows.length > 0) ||
    !sameLabels(initial.labels, current.labels) ||
    validateNodeLabels(rows, current)
  )
    return null;
  const labels = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return nodePolicyUpdate(latest, name, { labels });
}

export function missingPolicyNodes(cluster: Cluster) {
  const nodes = cluster.status?.resource_info?.node_resources;
  return (cluster.spec.nodes ?? [])
    .filter(
      (policy) =>
        Object.keys(policy.labels ?? {}).length > 0 && !nodes?.[policy.name],
    )
    .map((policy) => policy.name);
}
