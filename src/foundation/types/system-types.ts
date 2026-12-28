export type Feature = string;

export type FeatureCompatibility = {
  cluster_types: string[];
  min_cluster_version: string;
  require_features?: Feature[];
};

export type AcceleratorCapabilities = Record<
  string,
  { device_cordon?: FeatureCompatibility }
>;

export interface SystemInfo {
  capabilities?: {
    cluster_cache_providers?: string[];
    accelerators?: AcceleratorCapabilities;
  };
  grafana_url?: string;
  version: string;
}
