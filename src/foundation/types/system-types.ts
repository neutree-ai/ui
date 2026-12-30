export type Capability = string;

export type CapabilityRequirements = {
  cluster_types: string[];
  min_cluster_version: string;
  requires?: Capability[];
};

export type AcceleratorCapabilities = Record<
  string,
  {
    device_cordon?: CapabilityRequirements;
    device_placement?: CapabilityRequirements;
  }
>;

export interface SystemInfo {
  capabilities?: {
    cluster_cache_providers?: string[];
    accelerators?: AcceleratorCapabilities;
  };
  grafana_url?: string;
  version: string;
}
