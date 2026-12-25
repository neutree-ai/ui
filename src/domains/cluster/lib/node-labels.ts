import type { Cluster } from "../types";

export const labelPrefix = "neutree.ai/";
const reserved = new Set([
  "nvidia-vgpu-enabled",
  "ascend-vnpu-enabled",
  "ascend-card-type",
]);
const validPart = /^[a-zA-Z0-9](?:[a-zA-Z0-9_.-]{0,61}[a-zA-Z0-9])?$/;
type LabelDraft = { key: string; value: string };

export function managedNodeLabels(cluster: Cluster, name: string) {
  const policy = cluster.spec.nodes?.find((node) => node.name === name);
  const labels = policy?.labels ?? {};
  const info = cluster.status?.resource_info;
  const node = info?.node_resources?.[name];
  const actual = node?.labels ?? {};
  const replaced = Boolean(policy?.uid && node?.uid && policy.uid !== node.uid);
  const error =
    info?.node_label_errors?.[name] ?? info?.node_label_errors?.["*"];
  return {
    labels,
    actual,
    uid: node?.uid,
    policyUid: policy?.uid,
    replaced,
    error,
    editable:
      cluster.spec.type === "kubernetes" &&
      !cluster.metadata.deletion_timestamp &&
      Boolean(node?.uid || policy),
    pending: Object.entries(labels).some(
      ([key, value]) => actual[key] !== value,
    ),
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
      reserved.has(suffix)
    )
      return "clusters.nodeLabels.invalidKey";
    if (value !== "" && !validPart.test(value))
      return "clusters.nodeLabels.invalidValue";
    if (keys.has(key)) return "clusters.nodeLabels.duplicate";
    if (
      Object.hasOwn(current.actual, key) &&
      !Object.hasOwn(current.labels, key)
    )
      return "clusters.nodeLabels.external";
    keys.add(key);
  }
  if (rows.length && (!current.uid || current.replaced))
    return "clusters.nodeLabels.replaced";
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
    initial.uid !== current.uid ||
    initial.policyUid !== current.policyUid ||
    !sameLabels(initial.labels, current.labels) ||
    validateNodeLabels(rows, current)
  )
    return null;
  const spec = structuredClone(latest.spec);
  const nodes = spec.nodes ?? [];
  const previous = nodes.find((node) => node.name === name);
  const labels = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  const item = { ...previous, name, uid: current.uid, labels };
  spec.nodes = previous
    ? nodes.map((node) => (node.name === name ? item : node))
    : [...nodes, item];
  const config = spec.config.kubernetes_config;
  if (config && !config.kubeconfig) delete config.kubeconfig;
  const filters = new URLSearchParams({
    id: `eq.${latest.id}`,
    "metadata->>workspace": `eq.${latest.metadata.workspace}`,
    "metadata->>update_timestamp": `eq.${latest.metadata.update_timestamp}`,
  });
  return { url: `/clusters?${filters}`, values: { spec } };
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
