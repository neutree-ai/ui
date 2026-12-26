import { ChevronDown, ChevronRight, Server } from "lucide-react";
import { Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Table as UITable,
} from "@/components/ui/table";
import { isKubernetesCluster } from "@/domains/cluster/lib/cluster-type";
import {
  blockedCount,
  cordonSelection,
  deviceCordon,
  missingCordonNodes,
  nodeDeviceCordons,
  nodeScheduling,
} from "@/domains/cluster/lib/device-cordon";
import {
  managedNodeLabels,
  missingPolicyNodes,
} from "@/domains/cluster/lib/node-labels";
import type { Cluster } from "@/domains/cluster/types";
import type {
  AcceleratorSample,
  GpuAllocation,
  NodeL1CacheUsage,
} from "@/foundation/accelerator/accelerator-observations";
import { formatL1CacheUsage } from "@/foundation/accelerator/accelerator-observations";
import { productPeakTflops } from "@/foundation/accelerator/accelerator-tflops";
import { compareDevicesByOrderThenUuid } from "@/foundation/accelerator/device-resource-utils";
import {
  GpuObservationCard,
  type GpuObservationDisplay,
  GpuObservationTableHeader,
} from "@/foundation/accelerator/GpuObservationCard";
import { GpuSchedulingStatus } from "@/foundation/accelerator/GpuSchedulingStatus";
import { cn } from "@/foundation/lib/utils";
import { MetricBar } from "@/foundation/role/MetricBar";
import { formatToDecimal } from "@/foundation/role/unit";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import {
  groupedNodeLabels,
  nodeLabelGroup,
} from "@/foundation/type/node-labels";
import type {
  AcceleratorCapabilities,
  ClusterResourceInfo,
  DeviceResource,
  NodeResourceStatus,
} from "@/foundation/types/resource-types";
import { observedGpuFromDevice } from "../lib/observed-gpu";
import {
  acceleratorGroups,
  getAcceleratorProductQuantities,
  mixesDeviceProducts,
  nodeHasAccelerators,
  nodeHasHealthyDevice,
  nodeUsage,
} from "../lib/resource-status";
import { NodeLabelEditor, NodeLabelStatus } from "./NodeLabelEditor";
import { ResourceProgressBar } from "./ResourceProgressBar";
import { type CordonTarget, SchedulingEditor } from "./SchedulingEditor";

interface ProductGroupsBreakdownProps {
  allocatableGroups?: Record<string, number> | null;
  availableGroups?: Record<string, number> | null;
  devices: DeviceResource[];
  t: (key: string, options?: Record<string, unknown>) => string;
}

const ProductGroupsBreakdown = ({
  allocatableGroups,
  availableGroups,
  devices,
  t,
}: ProductGroupsBreakdownProps) => {
  if (!allocatableGroups || Object.keys(allocatableGroups).length === 0) {
    return null;
  }

  const entries = Object.entries(allocatableGroups);
  const usedByProduct = entries.map(([product, value]) => ({
    product,
    total: value,
    used: Math.max(value - (availableGroups?.[product] || 0), 0),
    blocked: blockedCount(devices, product),
  }));

  return (
    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
      {usedByProduct.map((item) => (
        <span key={item.product}>
          {t("clusters.fields.cardUsageSummary", {
            product: item.product,
            used: formatToDecimal(item.used, 0),
            total: formatToDecimal(item.total, 0),
          })}
          {item.blocked > 0 && (
            <span className="whitespace-nowrap">
              {" · "}
              {t("clusters.cordon.count", { count: item.blocked })}
            </span>
          )}
        </span>
      ))}
    </div>
  );
};

function NodeLabels({
  labels,
  t,
}: {
  labels: NodeResourceStatus["labels"];
  t: NodeResourcesTableProps["t"];
}) {
  const { primary, others } = groupedNodeLabels(labels);
  if (!primary.length && !others.length) return <EmptyValue />;
  const chip = ([key, value]: [string, string]) => (
    <span
      key={key}
      className={cn(
        "block w-fit max-w-full break-all rounded px-1.5 py-0.5 text-xs font-normal",
        [
          "bg-primary/10 text-primary",
          "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
          "bg-muted text-muted-foreground",
        ][nodeLabelGroup(key)],
      )}
    >
      {key}={value || t("clusters.fields.emptyLabelValue")}
    </span>
  );
  return (
    <div className="max-w-sm space-y-1 whitespace-normal">
      {primary.map(chip)}
      {others.length > 0 && (
        <details className="space-y-1 text-xs font-normal">
          <summary className="cursor-pointer text-primary">
            {t("clusters.fields.otherLabels", { count: others.length })}
          </summary>
          {others.map(chip)}
        </details>
      )}
    </div>
  );
}

interface NodeResourcesTableProps {
  cluster?: Cluster;
  capabilities?: AcceleratorCapabilities;
  canEdit?: boolean;
  nodeResources: Record<string, NodeResourceStatus>;
  acceleratorTypes: string[];
  t: (key: string, options?: Record<string, unknown>) => string;
  framed?: boolean;
  className?: string;
  samples?: AcceleratorSample[];
  allocations?: GpuAllocation[];
  gpuView?: GpuObservationDisplay;
  /** Source of each product's peak FP16 TFLOPS. */
  clusterResourceInfo?: ClusterResourceInfo | null;
  tflopsOverrides?: Record<string, number>;
  observationStatus?: string;
  onObservationRetry?: () => void;
  l1CacheByNode?: Record<string, NodeL1CacheUsage>;
}

export const NodeResourcesTable = ({
  cluster,
  capabilities,
  canEdit = false,
  nodeResources,
  acceleratorTypes,
  t,
  framed = true,
  className,
  samples = [],
  allocations = [],
  gpuView = "table",
  clusterResourceInfo,
  tflopsOverrides,
  observationStatus,
  onObservationRetry,
  l1CacheByNode,
}: NodeResourcesTableProps) => {
  const [target, setTarget] = useState<CordonTarget | null>(null);
  const [editor, setEditor] = useState<{
    cluster: Cluster;
    name: string;
  } | null>(null);
  const showNodeScheduling = isKubernetesCluster(cluster);
  const showLabels = showNodeScheduling;
  const nodes = Object.entries(nodeResources)
    .sort(
      ([, left], [, right]) =>
        Number(nodeHasAccelerators(right)) - Number(nodeHasAccelerators(left)),
    )
    .map(([nodeName, nodeStatus]) => {
      const policy =
        cluster && showNodeScheduling
          ? nodeDeviceCordons(cluster, nodeName, capabilities)
          : undefined;
      return {
        nodeName,
        nodeStatus,
        labelState:
          cluster && showLabels
            ? managedNodeLabels(cluster, nodeName)
            : undefined,
        scheduling:
          cluster && showNodeScheduling
            ? nodeScheduling(cluster, nodeName)
            : undefined,
        choices: canEdit ? (policy?.choices ?? []) : [],
        showCordon: policy?.showCordon ?? false,
        notice: policy?.notice,
      };
    });
  const notice = nodes.find((node) => node.notice)?.notice;
  const showActions = nodes.some(
    ({ choices, scheduling, labelState }) =>
      choices.length > 0 ||
      (canEdit && (scheduling?.editable || labelState?.editable)),
  );

  const [expandedNodeNames, setExpandedNodeNames] = useState<Set<string>>(
    () =>
      new Set(
        nodes
          .filter(({ nodeStatus }) => nodeHasHealthyDevice(nodeStatus))
          .map(({ nodeName }) => nodeName),
      ),
  );

  const toggleNodeDevices = (nodeName: string) => {
    setExpandedNodeNames((current) => {
      const next = new Set(current);
      if (next.has(nodeName)) {
        next.delete(nodeName);
        return next;
      }

      next.add(nodeName);
      return next;
    });
  };

  const controls = (
    <>
      {notice && (
        <p className="mb-3 text-sm text-muted-foreground">
          {t(`clusters.cordon.${notice.state}`, { version: notice.version })}
        </p>
      )}
      {target && (
        <SchedulingEditor
          target={target}
          capabilities={capabilities}
          onClose={() => setTarget(null)}
        />
      )}
      {editor && canEdit && (
        <NodeLabelEditor {...editor} onClose={() => setEditor(null)} />
      )}
      {cluster &&
        showLabels &&
        missingPolicyNodes(cluster).map((name) => (
          <div key={name} className="flex items-center gap-2">
            {t("clusters.nodeLabels.missing", { name })}
            {canEdit && managedNodeLabels(cluster, name).editable && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditor({ cluster, name })}
              >
                {t("clusters.nodeLabels.edit")}
              </Button>
            )}
          </div>
        ))}
      {cluster &&
        canEdit &&
        showNodeScheduling &&
        cluster.spec.nodes?.map(
          ({ name, disable }) =>
            disable &&
            !nodeResources[name] && (
              <Button
                type="button"
                key={name}
                variant="outline"
                onClick={() => setTarget({ cluster, name, node: true })}
              >
                {name} · {t("clusters.cordon.cancelNode")}
              </Button>
            ),
        )}
      {cluster && canEdit && showNodeScheduling && (
        <div className="flex flex-wrap justify-end gap-2 empty:hidden">
          {missingCordonNodes(cluster).map((name) => (
            <Button
              key={name}
              type="button"
              variant="outline"
              onClick={() => setTarget({ cluster, name })}
            >
              {name} · {t("clusters.cordon.manage")}
            </Button>
          ))}
        </div>
      )}
      {!nodes.length && (
        <p className="text-sm text-muted-foreground">
          {t("clusters.cordon.empty")}
        </p>
      )}
    </>
  );
  const table = (
    <div className={cn("overflow-x-auto", !framed && className)}>
      <UITable>
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-[180px]">
              {t("clusters.fields.nodeName")}
            </TableHead>
            {showLabels && (
              <TableHead className="min-w-[240px]">
                {t("common.fields.labels")}
              </TableHead>
            )}
            {showNodeScheduling && (
              <TableHead>{t("clusters.cordon.scheduling")}</TableHead>
            )}
            <TableHead className="min-w-[140px]">
              {t("common.fields.cpu")}
            </TableHead>
            <TableHead className="min-w-[140px]">
              {t("common.fields.memory")}
            </TableHead>
            {acceleratorTypes.map((accType) => (
              <TableHead key={accType} className="min-w-[140px]">
                {t(`clusters.acceleratorTypes.${accType}`, {
                  defaultValue: accType,
                })}
              </TableHead>
            ))}
            {showActions && (
              <TableHead className="w-px whitespace-nowrap text-right">
                {t("table.actions")}
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {nodes.map((row) => {
            const {
              nodeName,
              nodeStatus,
              choices,
              scheduling,
              showCordon,
              labelState,
            } = row;
            const hasDevices = (nodeStatus.devices?.length ?? 0) > 0;
            const isExpanded = expandedNodeNames.has(nodeName);
            const { cpu, memory } = nodeUsage(nodeStatus);
            const sortedDevices = [...(nodeStatus.devices ?? [])].sort(
              compareDevicesByOrderThenUuid,
            );
            const showProduct = mixesDeviceProducts(sortedDevices);
            const requested = cluster ? cordonSelection(cluster, nodeName) : [];
            const gpuRows = sortedDevices.map((device, index) => {
              const cordon = deviceCordon(device, requested, choices);
              return (
                <GpuObservationCard
                  key={device.uuid}
                  showActions={choices.length > 0}
                  schedulingAction={
                    cluster &&
                    cordon.editable && (
                      <Button
                        type="button"
                        variant="link"
                        className="h-auto p-0 text-xs"
                        onClick={(event) => {
                          event.stopPropagation();
                          setTarget({
                            cluster,
                            name: nodeName,
                            uuid: device.uuid,
                          });
                        }}
                      >
                        {cordon.restore
                          ? t("clusters.cordon.resume")
                          : t("clusters.cordon.block")}
                      </Button>
                    )
                  }
                  variant="inventory"
                  display={gpuView}
                  showProduct={showProduct}
                  observationStatus={observationStatus}
                  onRetry={onObservationRetry}
                  device={{
                    ...observedGpuFromDevice(nodeName, device, index),
                    schedulingState: showCordon ? cordon.state : undefined,
                    peakFP16TFLOPS: productPeakTflops(
                      clusterResourceInfo,
                      device.product,
                    ),
                  }}
                  tflopsOverrides={tflopsOverrides}
                  samples={samples}
                  allocations={allocations}
                />
              );
            });

            return (
              <Fragment key={nodeName}>
                <TableRow>
                  <TableCell className="font-medium align-top">
                    <div className="flex items-start gap-2">
                      {hasDevices ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0"
                          aria-label={t("clusters.actions.toggleNodeDevices", {
                            nodeName,
                          })}
                          aria-expanded={isExpanded}
                          onClick={() => toggleNodeDevices(nodeName)}
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </Button>
                      ) : (
                        <span className="h-7 w-7 shrink-0" />
                      )}
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-[var(--nt-stroke-neutral-trans-2)] text-muted-foreground">
                        <Server aria-hidden="true" className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 break-all pt-1">{nodeName}</span>
                    </div>
                  </TableCell>
                  {labelState && (
                    <TableCell className="align-top">
                      <NodeLabels labels={nodeStatus.labels} t={t} />
                      <NodeLabelStatus state={labelState} />
                    </TableCell>
                  )}
                  {showNodeScheduling && (
                    <TableCell className="text-xs">
                      <GpuSchedulingStatus state={scheduling?.state} />
                    </TableCell>
                  )}
                  <TableCell className="align-top">
                    <ResourceProgressBar
                      label=""
                      used={cpu.used}
                      total={cpu.total}
                      compact
                      series="teal"
                    />
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="space-y-2">
                      <ResourceProgressBar
                        label=""
                        used={memory.used}
                        total={memory.total}
                        unit="GiB"
                        compact
                        series="violet"
                      />
                      {l1CacheByNode?.[nodeName] &&
                        (() => {
                          const l1 = l1CacheByNode[nodeName];
                          const usage = formatL1CacheUsage(l1);
                          const l1Ratio =
                            l1.usedGiB != null && l1.capacityGiB > 0
                              ? Math.min(
                                  100,
                                  Math.max(
                                    0,
                                    (l1.usedGiB / l1.capacityGiB) * 100,
                                  ),
                                )
                              : null;
                          return (
                            <div
                              className="space-y-1 text-xs text-muted-foreground"
                              data-testid="node-l1-cache-bar"
                            >
                              <div className="flex items-center justify-between gap-2 tabular-nums">
                                <span>
                                  {t("observations.l1KvCache")}{" "}
                                  {usage.used ?? <EmptyValue />} /{" "}
                                  {usage.capacity ?? <EmptyValue />} GiB
                                </span>
                                <span>
                                  {l1Ratio != null ? (
                                    `${Math.round(l1Ratio)}%`
                                  ) : (
                                    <EmptyValue />
                                  )}
                                </span>
                              </div>
                              <MetricBar
                                size="sm"
                                series="blue"
                                value={l1Ratio}
                                track="subtle"
                              />
                            </div>
                          );
                        })()}
                    </div>
                  </TableCell>
                  {acceleratorTypes.map((accType) => {
                    const groups = acceleratorGroups(nodeStatus, accType);
                    return (
                      <TableCell key={accType} className="align-middle">
                        {groups.quantity === 0 ? (
                          <EmptyValue />
                        ) : (
                          <ProductGroupsBreakdown
                            allocatableGroups={getAcceleratorProductQuantities(
                              groups.allocatable,
                            )}
                            availableGroups={getAcceleratorProductQuantities(
                              groups.available,
                            )}
                            devices={showCordon ? sortedDevices : []}
                            t={t}
                          />
                        )}
                      </TableCell>
                    );
                  })}
                  {showActions && (
                    <TableCell className="whitespace-nowrap text-right">
                      <div className="flex flex-col items-end gap-1">
                        {cluster && canEdit && labelState?.editable && (
                          <Button
                            type="button"
                            variant="link"
                            className="h-auto p-0 text-xs"
                            onClick={() =>
                              setEditor({ cluster, name: nodeName })
                            }
                          >
                            {t("clusters.nodeLabels.edit")}
                          </Button>
                        )}
                        {cluster && canEdit && scheduling?.editable && (
                          <Button
                            type="button"
                            variant="link"
                            className="h-auto p-0 text-xs"
                            onClick={() =>
                              setTarget({
                                cluster,
                                name: nodeName,
                                node: true,
                              })
                            }
                          >
                            {scheduling.requested
                              ? scheduling.state === "blocked"
                                ? t("clusters.cordon.resumeNode")
                                : t("clusters.cordon.cancelNode")
                              : t("clusters.cordon.disableNode")}
                          </Button>
                        )}
                        {cluster && choices.length > 0 && (
                          <Button
                            type="button"
                            variant="link"
                            className="h-auto p-0 text-xs"
                            onClick={() =>
                              setTarget({ cluster, name: nodeName })
                            }
                          >
                            {t("clusters.cordon.manage")}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
                {isExpanded && hasDevices && (
                  <TableRow>
                    <TableCell
                      colSpan={
                        3 +
                        Number(showLabels) +
                        acceleratorTypes.length +
                        Number(showActions) +
                        Number(showNodeScheduling)
                      }
                    >
                      {scheduling?.excluded && (
                        <p className="mb-2 text-xs text-muted-foreground">
                          {t("clusters.cordon.nodeExcluded")}
                        </p>
                      )}
                      {gpuView === "table" ? (
                        <div className="w-0 min-w-full overflow-x-auto rounded-md border border-[var(--nt-stroke-neutral-trans-2)]">
                          <div role="table">
                            <GpuObservationTableHeader
                              variant="inventory"
                              showScheduling={showCordon}
                              showActions={choices.length > 0}
                            />
                            {gpuRows}
                          </div>
                        </div>
                      ) : (
                        <div
                          role="list"
                          className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr))]"
                        >
                          {gpuRows}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </UITable>
    </div>
  );

  if (!framed) {
    return (
      <>
        {controls}
        {table}
      </>
    );
  }

  return (
    <Card className={cn("mt-4", className)}>
      <CardHeader>
        <CardTitle>{t("clusters.sections.nodes")}</CardTitle>
      </CardHeader>
      <CardContent>
        {controls}
        {table}
      </CardContent>
    </Card>
  );
};
