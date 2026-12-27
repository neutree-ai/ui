import { getNodeSpec } from "@/foundation/accelerator/device-resource-utils";
import type { Cluster } from "../types";

export function buildNodePolicyUpdate(
  cluster: Cluster,
  nodeName: string,
  policyChange:
    | { disable: boolean }
    | { cordon_devices: string[] }
    | { labels: Record<string, string> },
) {
  const spec = structuredClone(cluster.spec);
  const { disable, cordon_devices, labels } = {
    ...getNodeSpec(cluster.spec.nodes, nodeName),
    ...policyChange,
  };
  const cordonedDevices = [...(cordon_devices ?? [])].sort();
  const hasLabels = labels && Object.keys(labels).length > 0;
  spec.nodes = (spec.nodes ?? []).filter((node) => node.name !== nodeName);
  if (disable || cordonedDevices.length || hasLabels)
    spec.nodes.push({
      name: nodeName,
      ...(hasLabels && { labels }),
      ...(disable ? { disable } : {}),
      cordon_devices: cordonedDevices,
    });
  const config = spec.config.kubernetes_config;
  if (config && !config.kubeconfig) delete config.kubeconfig;
  const filters = new URLSearchParams({
    id: `eq.${cluster.id}`,
    "metadata->>workspace": `eq.${cluster.metadata.workspace}`,
    "metadata->>update_timestamp": `eq.${cluster.metadata.update_timestamp}`,
  });
  return { url: `/clusters?${filters}`, values: { spec } };
}
