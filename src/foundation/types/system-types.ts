export type Capability = string;

export type CapabilityRequirements = {
  cluster_types: string[];
  min_cluster_version: string;
  requires?: Capability[];
};

export type AcceleratorCapabilities = Record<
  string,
  { device_cordon?: CapabilityRequirements }
>;

export interface SystemInfo {
  capabilities?: {
    cluster_cache_providers?: string[];
    accelerators?: AcceleratorCapabilities;
    reserved_node_labels?: string[];
  };
  grafana_url?: string;
  version: string;
}
