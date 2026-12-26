import { useList, useShow, useTranslation } from "@refinedev/core";
import { LayoutGrid, Table2 } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLocalStorage } from "react-use";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClusterCacheSection } from "@/domains/cluster/components/ClusterCacheSection";
import { ClusterResourceSummary } from "@/domains/cluster/components/ClusterResourceSummary";
import {
  ClusterUpgradeAction,
  ClusterUpgradeProvider,
} from "@/domains/cluster/components/ClusterUpgradeAction";
import { NodeResourcesTable } from "@/domains/cluster/components/NodeResourcesTable";
import { useClusterMonitorPanels } from "@/domains/cluster/hooks/use-cluster-monitor-panels";
import { clusterEndpointsFilter } from "@/domains/cluster/lib/cluster-endpoints";
import {
  isSshCluster,
  supportsZCache,
} from "@/domains/cluster/lib/cluster-type";
import {
  clusterHeaderFields,
  clusterRouterFields,
  clusterSshFields,
  modelCacheFields,
  modelCacheTitle,
} from "@/domains/cluster/lib/detail-fields";
import { getRayDashboardProxy } from "@/domains/cluster/lib/get-ray-dashboard-proxy";
import { clusterPhases } from "@/domains/cluster/lib/phases";
import { getZCacheDashboardProps } from "@/domains/cluster/lib/zcache-dashboard";
import type { Cluster } from "@/domains/cluster/types";
import { zcacheStatus } from "@/domains/cluster/types";
import EndpointEngine from "@/domains/endpoint/components/EndpointEngine";
import EndpointModel from "@/domains/endpoint/components/EndpointModel";
import type { Endpoint } from "@/domains/endpoint/types";
import {
  gpuAllocations,
  nodeL1CacheByNode,
} from "@/foundation/accelerator/accelerator-observations";
import {
  parseTflops,
  TFLOPS_ANNOTATION,
} from "@/foundation/accelerator/accelerator-tflops";
import type { GpuObservationDisplay } from "@/foundation/accelerator/GpuObservationCard";
import { useAcceleratorCapabilities } from "@/foundation/accelerator/use-accelerator-capabilities";
import { useAcceleratorObservations } from "@/foundation/accelerator/use-accelerator-observations";
import { Loader } from "@/foundation/components/Loader";
import { endpointPhases } from "@/foundation/endpoint-phase/endpoint-phases";
import GrafanaDashboard from "@/foundation/grafana/GrafanaDashboard";
import { GrafanaDashboardLink } from "@/foundation/grafana/GrafanaDashboardLink";
import { getClusterSplitDashboardProps } from "@/foundation/grafana/grafana-dashboard-configs";
import { useHasWorkspacePermission } from "@/foundation/hooks/use-has-permission";
import { useSystemApi } from "@/foundation/hooks/use-system-api";
import { useTranslation as useI18nTranslation } from "@/foundation/lib/i18n";
import { ObservationStatus } from "@/foundation/role/ObservationStatus";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import { DetailFields } from "@/foundation/scene/DetailFields";
import {
  detailTabsListClassName,
  detailTabTriggerClassName,
} from "@/foundation/scene/detail-tabs";
import { MetadataTimestampMeta } from "@/foundation/scene/MetadataTimestampMeta";
import { useMetadataColumns } from "@/foundation/scene/metadata-columns";
import { ShowPage } from "@/foundation/scene/ShowPage";
import { Table } from "@/foundation/scene/Table";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";
import type { BaseStatus } from "@/foundation/types/basic-types";

const MONITOR_PANEL_LABELS = {
  overview: "clusters.monitor.overview",
  routing: "clusters.monitor.routing",
  cache: "clusters.monitor.cache",
} as const;

export const ClustersShow = () => {
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(() => {
    const section = searchParams.get("section");
    return section === "cache" || section === "nodes" ? section : "basic";
  });
  // Live observations and the polling that feeds them serve the nodes and
  // cache tabs. Polling on the monitor tab would also rebuild the cache
  // dashboard's node variables and reload its iframe.
  const polling = tab !== "monitor";
  const {
    query: { data, isLoading },
  } = useShow<Cluster>({
    queryOptions: { refetchInterval: polling ? 10000 : false },
  });
  const record = data?.data;
  const workspace = record?.metadata.workspace;
  const { allowed: canEdit } = useHasWorkspacePermission(
    "cluster:update",
    workspace ?? "",
    { enabled: !!workspace },
  );
  const observations = useAcceleratorObservations(
    "clusters",
    record?.metadata.workspace,
    record?.metadata.name,
    polling,
  );
  const {
    data: clusterEndpoints,
    isLoading: endpointsLoading,
    isError: endpointsError,
  } = useList<Endpoint>({
    resource: "endpoints",
    meta: { workspace: record?.metadata.workspace, workspaced: true },
    filters: record ? clusterEndpointsFilter(record) : [],
    pagination: { mode: "off" },
    queryOptions: {
      enabled: !!record,
      refetchInterval: polling ? 15000 : false,
    },
  });
  const allocations = gpuAllocations(clusterEndpoints?.data ?? []);
  // The previous storage key was seeded with the old Table default, so it
  // cannot distinguish a saved choice from a default. Start a fresh key and
  // only persist after the user switches, while keeping it shared by cluster.
  const [storedGpuView, setGpuView] = useLocalStorage<GpuObservationDisplay>(
    "neutree.cluster.resources.gpu-view.v2",
  );
  const gpuView: GpuObservationDisplay =
    storedGpuView === "table" ? "table" : "cards";
  const hasGpuDevices =
    record?.status?.resource_info?.node_resources != null &&
    Object.values(record.status.resource_info.node_resources).some(
      (node) => (node.devices?.length ?? 0) > 0,
    );

  const { translate } = useTranslation();
  const { t } = useI18nTranslation();
  const { grafanaUrl, systemInfo } = useSystemApi();
  const acceleratorCapabilities = useAcceleratorCapabilities(
    tab === "nodes" && !!record,
  );

  const metadataColumns = useMetadataColumns({ resource: "endpoints" });

  const cacheStatus = zcacheStatus(record);
  const l1ByNode = nodeL1CacheByNode(cacheStatus?.nodes, observations.samples);
  const tflopsOverrides = parseTflops(
    record?.metadata.annotations?.[TFLOPS_ANNOTATION],
  );
  const {
    selectedPanel,
    setSelectedPanel,
    panels,
    showSelector,
    showMonitorTab,
  } = useClusterMonitorPanels(record);

  if (isLoading) {
    return <Loader className="h-4 text-primary" />;
  }

  if (!record) {
    return <div>{t("clusters.messages.notFound")}</div>;
  }

  const monitorDashboardProps = !grafanaUrl
    ? null
    : selectedPanel === "cache"
      ? getZCacheDashboardProps(grafanaUrl, {
          workspace: record.metadata.workspace,
          clusterName: record.metadata.name,
          status: cacheStatus,
        })
      : getClusterSplitDashboardProps(
          grafanaUrl,
          selectedPanel,
          record.metadata.name,
          record.metadata.workspace ?? "default",
        );

  const dashboardUrl = getRayDashboardProxy(data?.data);
  const showCacheTab = supportsZCache(record, systemInfo);
  // The deep link may name the cache tab before the capability is known.
  const activeTab = tab === "cache" && !showCacheTab ? "basic" : tab;
  return (
    <ClusterUpgradeProvider>
      <ShowPage
        record={record}
        showCurrentBreadcrumb={false}
        extraActions={(record) => (
          <ClusterUpgradeAction cluster={record as Cluster} />
        )}
      >
        <Tabs
          value={activeTab}
          onValueChange={setTab}
          className="flex h-full flex-col"
        >
          <ShowPage.ObjectHeader
            title={record.metadata.name}
            descriptionClassName="max-w-none"
            description={
              <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <DetailFields
                  inline
                  fields={clusterHeaderFields(record)}
                  record={record}
                />
                <MetadataTimestampMeta metadata={record.metadata} />
              </span>
            }
            status={
              <PhaseStatus
                status={record.status}
                phases={clusterPhases}
                hideWhenAbsent
              />
            }
          />
          <TabsList className={detailTabsListClassName}>
            <TabsTrigger value="basic" className={detailTabTriggerClassName}>
              {t("common.tabs.basic")}
            </TabsTrigger>
            <TabsTrigger value="nodes" className={detailTabTriggerClassName}>
              {t("clusters.sections.nodes")}
            </TabsTrigger>
            {showCacheTab && (
              <TabsTrigger value="cache" className={detailTabTriggerClassName}>
                {t("clusters.cache.title")}
              </TabsTrigger>
            )}
            {showMonitorTab && (
              <TabsTrigger
                value="monitor"
                className={detailTabTriggerClassName}
              >
                {t("common.tabs.monitor")}
              </TabsTrigger>
            )}
            {isSshCluster(record) && (
              <TabsTrigger value="ray" className={detailTabTriggerClassName}>
                {t("common.tabs.rayDashboard")}
              </TabsTrigger>
            )}
          </TabsList>
          <TabsContent
            value="basic"
            className="mt-0 flex-1 space-y-3 overflow-auto pt-4"
          >
            {record.spec.config.ssh_config && (
              <ShowPage.Section>
                <DetailFields
                  fields={clusterSshFields}
                  record={record.spec.config.ssh_config}
                />
              </ShowPage.Section>
            )}
            {record.spec.config.kubernetes_config && (
              <ShowPage.Section title={t("clusters.sections.router")}>
                <DetailFields
                  fields={clusterRouterFields}
                  record={record.spec.config.kubernetes_config}
                />
              </ShowPage.Section>
            )}
            {record.status?.resource_info && (
              <ShowPage.Section title={t("common.fields.resources")}>
                <ClusterResourceSummary
                  resourceInfo={record.status.resource_info}
                  t={t}
                />
              </ShowPage.Section>
            )}
            {Number(record.spec.config.model_caches?.length) > 0 ? (
              <ShowPage.Section
                title={translate("clusters.fields.modelCache.title")}
              >
                <div className="space-y-4">
                  {(record.spec.config.model_caches || []).map(
                    (cache, index) => {
                      return (
                        // Nested surfaces step down a radius level. Repeating
                        // the card radius inside a card reads as a seam rather
                        // than as containment.
                        <div
                          key={index}
                          className="rounded-md border border-[var(--nt-stroke-neutral-trans-2)] p-4"
                        >
                          <div className="flex items-center gap-1 pb-3 text-sm font-medium leading-none text-[var(--nt-text-neutral-super)]">
                            <span className="mr-1 text-xs">#{index + 1}</span>
                            {modelCacheTitle(cache, t)}
                          </div>

                          <DetailFields
                            fields={modelCacheFields(cache)}
                            record={cache}
                          />
                        </div>
                      );
                    },
                  )}
                </div>
              </ShowPage.Section>
            ) : null}
            <ShowPage.Section title={translate("endpoints.title")}>
              <Table
                showColumnVisibility={false}
                refineCoreProps={{
                  resource: "endpoints",
                  filters: { permanent: clusterEndpointsFilter(record) },
                }}
              >
                {metadataColumns.name}
                <Table.Column
                  header={t("common.fields.status")}
                  accessorKey="status"
                  id="status"
                  enableHiding
                  cell={({ getValue }) => (
                    <PhaseStatus
                      status={getValue() as unknown as BaseStatus}
                      phases={endpointPhases}
                    />
                  )}
                />
                <Table.Column
                  header={t("common.fields.model")}
                  accessorKey="status"
                  id="model"
                  enableHiding
                  cell={({ row }) => (
                    <EndpointModel
                      model={(row.original as Endpoint).spec.model}
                    />
                  )}
                />
                <Table.Column
                  header={t("common.fields.engine")}
                  accessorKey="spec.engine.engine"
                  id="engine"
                  enableHiding
                  cell={({ row }) => (
                    <EndpointEngine {...(row.original as Endpoint)} />
                  )}
                />
                {metadataColumns.creation_timestamp}
              </Table>
            </ShowPage.Section>
          </TabsContent>
          <TabsContent
            value="nodes"
            className="mt-0 flex-1 space-y-3 overflow-auto pt-4"
          >
            <ShowPage.Section
              title={t("clusters.sections.nodes")}
              actions={
                hasGpuDevices ? (
                  <SegmentedControl
                    ariaLabel={t("clusters.fields.gpuView")}
                    value={gpuView}
                    items={[
                      {
                        value: "table",
                        label: (
                          <>
                            <Table2 className="h-3.5 w-3.5" />
                            {t("clusters.options.tableView")}
                          </>
                        ),
                      },
                      {
                        value: "cards",
                        label: (
                          <>
                            <LayoutGrid className="h-3.5 w-3.5" />
                            {t("clusters.options.cardView")}
                          </>
                        ),
                      },
                    ]}
                    onValueChange={(value) =>
                      setGpuView(value as GpuObservationDisplay)
                    }
                  />
                ) : undefined
              }
            >
              <ObservationStatus status={observations.status} />
              <NodeResourcesTable
                capabilities={acceleratorCapabilities}
                cluster={record}
                canEdit={canEdit === true}
                nodeResources={
                  record.status?.resource_info?.node_resources ?? {}
                }
                l1CacheByNode={l1ByNode}
                samples={observations.samples}
                allocations={allocations}
                gpuView={gpuView}
                clusterResourceInfo={record.status?.resource_info}
                tflopsOverrides={tflopsOverrides}
                observationStatus={observations.status}
                onObservationRetry={observations.refetch}
                acceleratorTypes={Object.keys(
                  record.status?.resource_info?.allocatable
                    ?.accelerator_groups || {},
                )}
                t={t}
                framed={false}
              />
            </ShowPage.Section>
          </TabsContent>
          {showCacheTab && (
            <TabsContent
              value="cache"
              className="mt-0 flex-1 space-y-3 overflow-auto pt-4"
            >
              <ClusterCacheSection
                cluster={record}
                l1CacheByNode={l1ByNode}
                endpoints={clusterEndpoints?.data}
                endpointsLoading={endpointsLoading}
                endpointsError={endpointsError}
              />
            </TabsContent>
          )}
          {showMonitorTab && (
            <TabsContent
              value="monitor"
              className="mt-0 flex-1 overflow-hidden pt-4"
            >
              {grafanaUrl ? (
                <div className="flex flex-col gap-4 h-full">
                  <div className="flex items-center justify-between gap-4 pb-2">
                    {showSelector && (
                      <SegmentedControl
                        ariaLabel={t("common.tabs.monitor")}
                        items={panels.map((panel) => ({
                          value: panel,
                          label: t(MONITOR_PANEL_LABELS[panel]),
                        }))}
                        value={selectedPanel}
                        onValueChange={setSelectedPanel}
                      />
                    )}
                    {monitorDashboardProps && (
                      <div className="ml-auto shrink-0">
                        <GrafanaDashboardLink {...monitorDashboardProps} />
                      </div>
                    )}
                  </div>
                  {monitorDashboardProps && (
                    <GrafanaDashboard
                      {...monitorDashboardProps}
                      className="flex-1"
                    />
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-center h-full">
                  <p className="text-muted-foreground">
                    {t("common.messages.grafanaNotConfigured")}
                  </p>
                </div>
              )}
            </TabsContent>
          )}
          {isSshCluster(record) && (
            <TabsContent value="ray" className="mt-0 flex-1">
              {dashboardUrl && (
                <iframe
                  src={dashboardUrl}
                  className="w-full h-full"
                  title={t("common.tabs.rayDashboard")}
                />
              )}
            </TabsContent>
          )}
        </Tabs>
      </ShowPage>
    </ClusterUpgradeProvider>
  );
};
