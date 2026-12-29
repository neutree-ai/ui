import { fireEvent, render as renderUI, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeGpuDevice,
  makeNodeResources,
  makeResourceInfo,
} from "@/foundation/testing/resource-builders";

const render = (ui: ReactNode) => renderUI(ui, { wrapper: MemoryRouter });

const { useShowMock } = vi.hoisted(() => ({
  useShowMock: vi.fn(),
}));
const systemCapabilities = vi.hoisted(() => ({
  cacheProviders: ["zcache"] as string[],
  grafanaUrl: null as string | null,
  systemInfoError: null as Error | null,
  canEdit: true,
}));

vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasWorkspacePermission: (permission: string, workspace: string) => ({
    allowed:
      systemCapabilities.canEdit &&
      permission === "cluster:update" &&
      workspace === "design-lab",
  }),
}));

vi.mock("@refinedev/core", () => ({
  useShow: useShowMock,
  useCustomMutation: () => ({ mutateAsync: vi.fn() }),
  useDataProvider: () => vi.fn(),
  useInvalidate: () => vi.fn(),
  useCustom: ({ url }: { url: string }) => ({
    error: url === "/system/info" ? systemCapabilities.systemInfoError : null,
    data:
      url === "/system/info"
        ? {
            data: {
              grafana_url: systemCapabilities.grafanaUrl,
              capabilities: {
                cluster_cache_providers: systemCapabilities.cacheProviders,
                accelerators: {
                  nvidia_gpu: {
                    device_cordon: {
                      cluster_types: ["kubernetes"],
                      min_cluster_version: "1.3.1-0",
                      requires: ["accelerator_virtualization"],
                    },
                  },
                },
              },
            },
          }
        : undefined,
    isLoading: false,
  }),
  useList: () => ({ data: { data: [] } }),
  useTranslation: () => ({ translate: (key: string) => key }),
}));

vi.mock("@/components/ui/tabs", () => ({
  Tabs: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TabsContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TabsList: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TabsTrigger: ({ children }: { children: ReactNode }) => (
    <button type="button">{children}</button>
  ),
}));

vi.mock("@/domains/cluster/components/ClusterResourceSummary", () => ({
  ClusterResourceSummary: ({ resourceInfo }: { resourceInfo: unknown }) => (
    <div data-testid="cluster-resource-summary">
      {JSON.stringify(resourceInfo)}
    </div>
  ),
}));

vi.mock("@/domains/cluster/components/ClusterCacheSection", () => ({
  ClusterCacheSection: () => <div data-testid="cluster-cache-section" />,
}));

vi.mock("@/foundation/scene/ShowPage", () => {
  const ShowPage = ({ children }: { children: ReactNode }) => (
    <main>{children}</main>
  );
  ShowPage.ObjectHeader = ({ title }: { title: ReactNode }) => <h1>{title}</h1>;
  ShowPage.Meta = ({ children }: { children: ReactNode }) => (
    <span>{children}</span>
  );
  ShowPage.Section = ({
    title,
    actions,
    children,
  }: {
    title?: ReactNode;
    actions?: ReactNode;
    children: ReactNode;
  }) => (
    <section>
      {title && <h2>{title}</h2>}
      {actions}
      {children}
    </section>
  );
  ShowPage.Row = ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  );
  return { ShowPage };
});

vi.mock("@/domains/cluster/components/ClusterUpgradeAction", () => ({
  ClusterUpgradeAction: () => null,
  ClusterUpgradeProvider: ({ children }: { children: ReactNode }) => (
    <>{children}</>
  ),
}));

vi.mock("@/domains/cluster/components/ClusterUpgradeTip", () => ({
  ClusterUpgradeTip: () => null,
}));
vi.mock("@/foundation/role/PhaseStatus", () => ({
  PhaseStatus: () => null,
}));
vi.mock("@/domains/cluster/components/ClusterType", () => ({
  default: () => null,
}));
vi.mock("@/domains/endpoint/components/EndpointEngine", () => ({
  default: () => null,
}));
vi.mock("@/domains/endpoint/components/EndpointModel", () => ({
  default: () => null,
}));
vi.mock("@/foundation/scene/ShowButton", () => ({
  ShowButton: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/foundation/role/Timestamp", () => ({ default: () => null }));
vi.mock("@/foundation/scene/Table", () => {
  const Table = ({ children }: { children: ReactNode }) => (
    <div data-testid="endpoint-table">{children}</div>
  );
  Table.Column = () => null;
  return { Table };
});
vi.mock("@/foundation/scene/metadata-columns", () => ({
  useMetadataColumns: () => ({ name: null, creation_timestamp: null }),
}));

import { ClustersShow } from "./show";

const showCluster = ({
  name = "gpu-cluster",
  workspace = "design-lab",
  spec = {},
  status = {},
}: {
  name?: string;
  workspace?: string;
  spec?: Record<string, unknown>;
  status?: Record<string, unknown>;
} = {}) =>
  useShowMock.mockReturnValue({
    query: {
      isLoading: false,
      data: {
        data: {
          metadata: {
            name,
            workspace,
            creation_timestamp: "2026-08-25T00:00:00Z",
          },
          spec: {
            type: "kubernetes",
            version: status.version ?? "v1.2.0",
            image_registry: "default",
            accelerator_virtualization: { enabled: true },
            config: {},
            ...spec,
          },
          status,
        },
      },
    },
  });

describe("ClustersShow", () => {
  beforeEach(() => {
    useShowMock.mockReset();
    window.localStorage.clear();
    systemCapabilities.cacheProviders = ["zcache"];
    systemCapabilities.grafanaUrl = null;
    systemCapabilities.systemInfoError = null;
    systemCapabilities.canEdit = true;
  });

  it("renders loading and missing-record states", () => {
    useShowMock.mockReturnValueOnce({
      query: { data: undefined, isLoading: true },
    });
    const loading = render(<ClustersShow />);
    expect(loading.container.querySelector("title")?.textContent).toBe(
      "Loading...",
    );
    loading.unmount();

    useShowMock.mockReturnValueOnce({
      query: { data: undefined, isLoading: false },
    });
    render(<ClustersShow />);
    screen.getByText("clusters.messages.notFound");
  });

  it("offers scheduling on CPU workers and shows pending restoration", () => {
    showCluster({
      spec: { accelerator_virtualization: { enabled: false } },
      status: {
        version: "v1.4.0",
        resource_info: {
          node_resources: {
            worker: makeNodeResources({ unschedulable: false }),
            restoring: makeNodeResources({ unschedulable: true }),
          },
        },
      },
    });
    render(<ClustersShow />);
    const disable = screen.getByRole("button", {
      name: "clusters.cordon.disableNode",
    });
    screen.getByText("clusters.cordon.applying");
    expect(
      screen.queryByRole("button", { name: "clusters.cordon.resumeNode" }),
    ).toBeNull();
    fireEvent.click(disable);
    screen.getByText("clusters.cordon.lastNode");
  });

  it("confirms withdrawal without promising to resume scheduling on a missing node", () => {
    showCluster({
      spec: { nodes: [{ name: "removed", disable: true }] },
      status: { resource_info: { node_resources: {} } },
    });
    render(<ClustersShow />);
    fireEvent.click(
      screen.getByRole("button", {
        name: /removed.*clusters.cordon.cancelNode/,
      }),
    );
    screen.getByRole("dialog", { name: /clusters.cordon.cancelNode.*removed/ });
    screen.getByText("clusters.cordon.cancelNodeImpact");
  });

  it("allows withdrawal but ignores cached accelerator capabilities after a failed system info refresh", () => {
    systemCapabilities.systemInfoError = new Error(
      "Failed to refresh system info",
    );
    showCluster({
      spec: { nodes: [{ name: "worker", cordon_devices: ["gpu-a"] }] },
      status: {
        version: "v1.4.0",
        resource_info: {
          node_resources: {
            worker: makeNodeResources({
              allocatable: makeResourceInfo(8, 16, { "Tesla-T4": 2 }),
              devices: [
                makeGpuDevice("gpu-a", null, { unschedulable: true }),
                makeGpuDevice("gpu-b", null, { unschedulable: false }),
              ],
            }),
          },
        },
      },
    });
    render(<ClustersShow />);
    screen.getByRole("button", { name: "clusters.cordon.resume" });
    expect(
      screen.queryByRole("button", { name: "clusters.cordon.block" }),
    ).toBeNull();
  });

  it.each([true, false])(
    "uses the cluster workspace update permission for both scheduling controls (can edit: %s)",
    (allowed) => {
      systemCapabilities.canEdit = allowed;
      showCluster({
        status: {
          version: "v1.4.0",
          resource_info: {
            node_resources: {
              worker: makeNodeResources({
                unschedulable: false,
                allocatable: makeResourceInfo(16, 64, { "Tesla-T4": 1 }),
                devices: [
                  makeGpuDevice("gpu-a", null, { unschedulable: false }),
                ],
              }),
            },
          },
        },
      });
      render(<ClustersShow />);
      screen.getByText("worker");
      for (const name of [
        "clusters.cordon.disableNode",
        "clusters.cordon.manage",
      ]) {
        expect(screen.queryAllByRole("button", { name })).toHaveLength(
          allowed ? 1 : 0,
        );
      }
    },
  );

  it("defaults to cards and remembers the GPU view across clusters", () => {
    const status = {
      phase: "Running",
      version: "v1.2.0",
      resource_info: {
        allocatable: makeResourceInfo(16, 64, { "Tesla-T4": 1 }),
        available: null,
        node_resources: {
          "node-a": makeNodeResources({ devices: [makeGpuDevice("gpu-a")] }),
        },
      },
    };
    showCluster({ status });

    const firstCluster = render(<ClustersShow />);

    screen.getByRole("heading", { level: 1, name: "gpu-cluster" });
    expect(
      screen.getByTestId("cluster-resource-summary").textContent,
    ).toContain('"cpu":16');
    expect(screen.queryByText("observations.flops")).toBeNull();
    screen.getByText("node-a");
    expect(
      screen
        .getByRole("button", { name: "clusters.options.cardView" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    screen.getByTestId("gpu-inventory-card");

    fireEvent.click(
      screen.getByRole("button", { name: "clusters.options.tableView" }),
    );
    screen.getByTestId("gpu-inventory-row");
    expect(screen.queryByTestId("gpu-inventory-card")).toBeNull();

    firstCluster.unmount();
    showCluster({ name: "another-gpu-cluster", status });
    render(<ClustersShow />);

    screen.getByRole("heading", {
      level: 1,
      name: "another-gpu-cluster",
    });
    screen.getByTestId("gpu-inventory-row");
  });

  // The API requires router.replicas / resources.cpu / resources.memory for a
  // Kubernetes cluster, so a record without them can only come from a gap in
  // the data. Each row still shows the placeholder rather than an empty cell.
  it("shows the placeholder for a router that reports no capacity", () => {
    showCluster({
      spec: {
        config: {
          kubernetes_config: { router: { access_mode: "LoadBalancer" } },
        },
      },
      status: { phase: "Running", version: "v1.2.0" },
    });

    render(<ClustersShow />);

    expect(screen.getAllByTestId("empty-value")).toHaveLength(3);
  });

  it("still renders the page for a cluster with no phase yet", () => {
    showCluster();

    render(<ClustersShow />);

    screen.getByRole("heading", { level: 1, name: "gpu-cluster" });
    screen.getByTestId("endpoint-table");
  });

  it("moves KV cache into its own tab for Kubernetes clusters", () => {
    showCluster();

    render(<ClustersShow />);

    screen.getByText("clusters.cache.title");
    screen.getByTestId("cluster-cache-section");
  });

  it("hides the KV cache tab when the deployment has no cache provider", () => {
    systemCapabilities.cacheProviders = [];
    showCluster();

    render(<ClustersShow />);

    expect(screen.queryByText("clusters.cache.title")).toBeNull();
    expect(screen.queryByTestId("cluster-cache-section")).toBeNull();
  });

  it("scopes the Router iframe to the current record and hides routing on SSH", () => {
    systemCapabilities.grafanaUrl = "/api/v1/grafana";
    showCluster();
    const view = render(<ClustersShow />);
    const iframeUrl = (id: string) =>
      new URL(
        screen.getByTitle<HTMLIFrameElement>(`Grafana Dashboard ${id}`).src,
      );
    expect(
      iframeUrl("neutree-cluster-overview-embed").searchParams.get(
        "_dash.hideVariables",
      ),
    ).toBe("true");

    fireEvent.click(
      screen.getByRole("button", { name: "clusters.monitor.routing" }),
    );
    expect(iframeUrl("router").searchParams.get("var-Workspace")).toBe(
      "design-lab",
    );
    showCluster({ name: "other-cluster", workspace: "other-team" });
    view.rerender(<ClustersShow />);
    expect(iframeUrl("router").searchParams.get("var-Cluster")).toBe(
      "other-cluster",
    );
    expect(iframeUrl("router").searchParams.get("var-Workspace")).toBe(
      "other-team",
    );

    showCluster({
      spec: { cache: { provider: "zcache", options: { enabled: true } } },
    });
    view.rerender(<ClustersShow />);
    fireEvent.click(
      screen.getByRole("button", { name: "clusters.monitor.cache" }),
    );
    iframeUrl("neutree-zcache-embed");
    fireEvent.click(
      screen.getByRole("button", { name: "clusters.monitor.routing" }),
    );

    showCluster({ spec: { type: "ssh" } });
    view.rerender(<ClustersShow />);
    expect(
      screen.queryByRole("button", { name: "clusters.monitor.routing" }),
    ).toBeNull();
    iframeUrl("neutree-cluster-overview-embed");
  });
});
