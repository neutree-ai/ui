export interface GrafanaDashboardConfig {
  baseUrl: string;
  dashboardId: string;
  orgId?: number;
  theme?: "light" | "dark";
  timezone?: string;
  variables?: Record<string, string | string[]>;
}

export interface GrafanaDashboardUrlOptions {
  dashboardConfig: GrafanaDashboardConfig;
  resolvedTheme?: string;
  initialFrom?: string;
  initialTo?: string;
  initialRefresh?: string;
  hideVariables?: boolean;
  hideTimePicker?: boolean;
  /** Kiosk mode strips Grafana's chrome for embedding; a deep link keeps it. */
  kiosk?: boolean;
}

export function buildGrafanaDashboardUrl({
  dashboardConfig,
  resolvedTheme,
  initialFrom = "now-1h",
  initialTo = "now",
  initialRefresh = "30s",
  hideVariables = false,
  hideTimePicker = false,
  kiosk = true,
}: GrafanaDashboardUrlOptions): string {
  const params = new URLSearchParams({ from: initialFrom, to: initialTo });

  if (initialRefresh) {
    params.append("refresh", initialRefresh);
  }

  if (dashboardConfig.orgId) {
    params.append("orgId", dashboardConfig.orgId.toString());
  }

  const theme =
    dashboardConfig.theme || (resolvedTheme === "dark" ? "dark" : "light");
  params.append("theme", theme);

  if (dashboardConfig.timezone) {
    params.append("timezone", dashboardConfig.timezone);
  }

  if (dashboardConfig.variables) {
    for (const [key, value] of Object.entries(dashboardConfig.variables)) {
      for (const item of Array.isArray(value) ? value : [value]) {
        params.append(`var-${key}`, item);
      }
    }
  }

  let result = `${dashboardConfig.baseUrl}/d/${dashboardConfig.dashboardId}?${params}`;
  if (kiosk) result += "&kiosk";
  if (hideVariables) {
    result += "&_dash.hideVariables=true";
  }
  if (hideTimePicker) {
    result += "&_dash.hideTimePicker=true";
  }
  return result;
}
