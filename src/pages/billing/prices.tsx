import { useParsed } from "@refinedev/core";
import {
  ChevronDown,
  ChevronRight,
  History,
  Pencil,
  Search,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BulkEditDialog } from "@/domains/billing/components/BulkEditDialog";
import { EndpointName } from "@/domains/billing/components/EndpointName";
import { MeteringDialog } from "@/domains/billing/components/MeteringDialog";
import { PriceHistorySheet } from "@/domains/billing/components/PriceHistorySheet";
import { TargetStatusBadge } from "@/domains/billing/components/TargetStatusBadge";
import { useBillingTargets } from "@/domains/billing/hooks/use-billing";
import {
  type EndpointGroup,
  type EndpointKindFilter,
  filterTargets,
  groupByEndpoint,
  KIND_FILTERS,
  type PriceListFilters,
  readPriceListFilters,
  STATUS_FILTERS,
  targetId,
  targetRowView,
  writePriceListFilters,
} from "@/domains/billing/lib/billing-display";
import { billingErrorMessage } from "@/domains/billing/lib/billing-errors";
import { workspaceCurrency } from "@/domains/billing/lib/price-form";
import type { BillingTarget } from "@/domains/billing/types";
import { AppBreadcrumbs } from "@/foundation/components/AppBreadcrumbs";
import { useDebouncedValue } from "@/foundation/hooks/use-debounced-value";
import { useHasWorkspacePermission } from "@/foundation/hooks/use-has-permission";
import { isValidWorkspace } from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { ListPage } from "@/foundation/scene/ListPage";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";

type RowView = ReturnType<typeof targetRowView>;

const selectionState = (
  ids: string[],
  selected: ReadonlySet<string>,
): boolean | "indeterminate" => {
  const count = ids.filter((id) => selected.has(id)).length;
  if (count === 0) return false;
  return count === ids.length ? true : "indeterminate";
};

const PriceValue = ({
  value,
  currency,
  caption,
}: {
  value: string | null;
  currency: string | null;
  caption?: string;
}) => {
  const { t } = useTranslation();
  if (value == null) {
    return caption ? (
      <span className="text-xs text-muted-foreground">{caption}</span>
    ) : (
      <EmptyValue />
    );
  }
  return (
    <div className="whitespace-nowrap">
      <span className="font-mono text-sm tabular-nums">{value}</span>
      {currency && (
        <span className="ml-1 text-xs text-muted-foreground">{currency}</span>
      )}
      <div className="text-xs text-muted-foreground">
        {caption ?? t("billing_prices.price.perMillion")}
      </div>
    </div>
  );
};

const MeteringState = ({ enabled }: { enabled: boolean }) => {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap text-sm",
        enabled
          ? "text-[var(--nt-text-neutral-primary)]"
          : "text-muted-foreground",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          enabled
            ? "bg-[var(--nt-fill-positive-base)]"
            : "bg-[var(--nt-fill-neutral-trans-5)]",
        )}
      />
      {t(
        enabled ? "billing_prices.metering.on" : "billing_prices.metering.off",
      )}
    </span>
  );
};

const TargetCell = ({
  row,
  endpoint,
}: {
  row: RowView;
  endpoint?: ReactNode;
}) => (
  <div className={cn("min-w-48 max-w-64", !endpoint && "pl-8")}>
    {endpoint && <div className="mb-1">{endpoint}</div>}
    <div className="max-w-72 break-words font-mono text-xs text-muted-foreground">
      {row.model ?? <EmptyValue />}
    </div>
  </div>
);

export const BillingPricesList = () => {
  const { t } = useTranslation();
  const { params } = useParsed();
  const workspace = (params?.workspace as string) ?? "";
  const concrete = isValidWorkspace(workspace);
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readPriceListFilters(searchParams);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<BillingTarget | null>(null);
  const [historyTarget, setHistoryTarget] = useState<BillingTarget | null>(
    null,
  );
  const [bulkOpen, setBulkOpen] = useState(false);

  const canManage =
    useHasWorkspacePermission("billing:manage", workspace, {
      enabled: concrete,
    }).allowed === true;
  const { data, isLoading, error, refetch } = useBillingTargets(
    workspace,
    concrete,
  );
  const targets = data ?? [];
  const { query, kind, showDeleted, status } = filters;
  const { rows, counts } = useMemo(
    () => filterTargets(data ?? [], { query, kind, showDeleted, status }),
    [data, query, kind, showDeleted, status],
  );
  const groups = useMemo(() => groupByEndpoint(rows), [rows]);
  const columnCount = 10 + (canManage ? 1 : 0);
  const rowIds = rows.map(targetId);
  const selectedTargets = rows.filter((target) =>
    selected.has(targetId(target)),
  );

  const setFilters = (change: Partial<PriceListFilters>) => {
    setSelected(new Set());
    setBulkOpen(false);
    setSearchParams((previous) => writePriceListFilters(previous, change), {
      replace: true,
    });
  };

  // The box keeps its own text; the URL, and so the rows, follow it debounced.
  const [search, setSearch] = useState(query);
  const debouncedSearch = useDebouncedValue(search);
  const writtenSearch = useRef(debouncedSearch);
  useEffect(() => {
    if (writtenSearch.current === debouncedSearch) return;
    writtenSearch.current = debouncedSearch;
    setFilters({ query: debouncedSearch });
  });

  const toggle = (set: Set<string>, id: string, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  };

  const selectTargets = (ids: string[], on: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      ids.forEach((id) => {
        if (on) next.add(id);
        else next.delete(id);
      });
      return next;
    });
  };

  const toggleGroup = (group: EndpointGroup) =>
    setCollapsed((current) =>
      toggle(current, group.id, !current.has(group.id)),
    );

  const targetRows = (target: BillingTarget, endpoint?: ReactNode) => {
    const row = targetRowView(target);
    const isSelected = selected.has(row.id);
    const label = `${row.endpoint} / ${row.model ?? ""}`;
    return [
      <TableRow
        key={row.id}
        data-metered={row.metered}
        className={cn(
          !row.metered && "bg-[var(--nt-fill-neutral-opaque-1)]",
          isSelected && "bg-[var(--nt-fill-outstanding-thin)]",
        )}
      >
        {canManage && (
          <TableCell className="w-10">
            <Checkbox
              checked={isSelected}
              aria-label={t("billing_prices.selection.target", {
                target: label,
              })}
              onCheckedChange={(on) =>
                setSelected((current) => toggle(current, row.id, on === true))
              }
            />
          </TableCell>
        )}
        <TableCell>
          <TargetCell row={row} endpoint={endpoint} />
        </TableCell>
        <TableCell>
          <MeteringState enabled={row.metered} />
        </TableCell>
        <TableCell>
          {row.price ? (
            <span className="whitespace-nowrap text-xs">
              {t(`billing_prices.mode.${row.price.mode}`)}
            </span>
          ) : (
            <EmptyValue />
          )}
        </TableCell>
        <TableCell>
          <PriceValue
            value={row.price?.mode === "unified" ? row.price.unified : null}
            currency={row.price?.currency ?? null}
          />
        </TableCell>
        <TableCell>
          <PriceValue
            value={row.price?.mode === "split" ? row.price.input : null}
            currency={row.price?.currency ?? null}
          />
        </TableCell>
        <TableCell>
          <PriceValue
            value={row.price?.mode === "split" ? row.price.output : null}
            currency={row.price?.currency ?? null}
          />
        </TableCell>
        <TableCell>
          <PriceValue
            value={row.price?.mode === "split" ? row.price.cacheRead : null}
            currency={row.price?.currency ?? null}
            caption={
              row.price?.mode === "split" && row.price.cacheRead == null
                ? t("billing_prices.price.usesInput")
                : undefined
            }
          />
        </TableCell>
        <TableCell>
          {row.effectiveFrom ? (
            <div className="whitespace-nowrap">
              <div className="text-sm">{row.effectiveFrom}</div>
              {row.version != null && (
                <div className="text-xs text-muted-foreground">
                  {t("billing_prices.price.version", {
                    version: row.version,
                  })}
                </div>
              )}
            </div>
          ) : (
            <EmptyValue />
          )}
        </TableCell>
        <TableCell>
          <TargetStatusBadge status={row.status} />
        </TableCell>
        <TableCell>
          <div className="flex items-center justify-end gap-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-haspopup="dialog"
              onClick={() => setHistoryTarget(target)}
            >
              <History className="size-4" />
              {t("billing_prices.actions.history")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!canManage}
              title={canManage ? undefined : t("billing_prices.readOnly")}
              onClick={() => setEditing(target)}
            >
              <Pencil className="size-4" />
              {t("billing_prices.metering.edit")}
            </Button>
          </div>
        </TableCell>
      </TableRow>,
    ];
  };

  const endpointName = (group: EndpointGroup) => (
    <EndpointName
      endpoint={group.endpoint}
      endpointKind={group.endpointKind}
      deleted={group.deleted}
    />
  );

  const body = () => {
    if (isLoading) {
      return Array.from({ length: 4 }, (_, index) => (
        <TableRow key={index}>
          <TableCell colSpan={columnCount}>
            <Skeleton className="h-5 w-full" />
          </TableCell>
        </TableRow>
      ));
    }
    if (error) {
      return (
        <TableRow>
          <TableCell colSpan={columnCount}>
            <EmptyState variant="page" className="space-y-3">
              <div>
                {billingErrorMessage(t, error, "billing_prices.loadFailed")}
              </div>
              <Button type="button" variant="outline" onClick={() => refetch()}>
                {t("billing_prices.retry")}
              </Button>
            </EmptyState>
          </TableCell>
        </TableRow>
      );
    }
    if (!rows.length) {
      return (
        <TableRow>
          <TableCell colSpan={columnCount}>
            <EmptyState variant="page">
              {targets.length
                ? t("billing_prices.noMatch")
                : t("billing_prices.empty")}
            </EmptyState>
          </TableCell>
        </TableRow>
      );
    }
    return groups.flatMap((group) => {
      if (group.targets.length === 1) {
        return targetRows(group.targets[0], endpointName(group));
      }
      const open = !collapsed.has(group.id);
      const groupIds = group.targets.map(targetId);
      const groupSelected = selectionState(groupIds, selected);
      return [
        <TableRow
          key={group.id}
          data-endpoint-group={group.endpoint}
          className="bg-muted/40 hover:bg-muted/40"
        >
          {canManage && (
            <TableCell className="w-10">
              <Checkbox
                checked={groupSelected}
                aria-label={t("billing_prices.selection.group", {
                  endpoint: group.endpoint,
                })}
                onCheckedChange={(on) => selectTargets(groupIds, on === true)}
              />
            </TableCell>
          )}
          <TableCell
            colSpan={canManage ? columnCount - 1 : columnCount}
            className="py-2"
          >
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-6"
                aria-expanded={open}
                aria-label={t(
                  open
                    ? "billing_prices.group.collapse"
                    : "billing_prices.group.expand",
                  { endpoint: group.endpoint },
                )}
                onClick={() => toggleGroup(group)}
              >
                {open ? (
                  <ChevronDown className="size-4" />
                ) : (
                  <ChevronRight className="size-4" />
                )}
              </Button>
              {endpointName(group)}
              <span className="text-xs text-muted-foreground">
                {t("billing_prices.group.models", {
                  count: group.targets.length,
                })}
                {" · "}
                {t("billing_prices.group.unpriced", {
                  count: group.unpriced,
                })}
              </span>
            </div>
          </TableCell>
        </TableRow>,
        ...(open ? group.targets.flatMap((target) => targetRows(target)) : []),
      ];
    });
  };

  return (
    <ListPage
      resource="billing_prices"
      breadcrumb={<AppBreadcrumbs showCurrent={false} />}
      canCreate={false}
      hint={t("billing_prices.hint")}
    >
      {!concrete ? (
        <EmptyState variant="page">
          {t("billing_prices.pickWorkspace")}
        </EmptyState>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                placeholder={t("billing_prices.search")}
                aria-label={t("billing_prices.search")}
                className="pl-8"
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <Select
              value={kind}
              onValueChange={(value) =>
                setFilters({ kind: value as EndpointKindFilter })
              }
            >
              <SelectTrigger
                className="w-[200px]"
                aria-label={t("billing_prices.columns.endpointType")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KIND_FILTERS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {value === "all"
                      ? t("billing_prices.filters.allEndpointTypes")
                      : t(`billing_prices.endpointType.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <SegmentedControl
              ariaLabel={t("billing_prices.columns.status")}
              value={status}
              items={STATUS_FILTERS.map((value) => ({
                value,
                label: (
                  <>
                    {value === "all"
                      ? t("billing_prices.filters.allStatuses")
                      : t(`billing_prices.status.${value}`)}{" "}
                    <span className="tabular-nums opacity-70">
                      {counts[value]}
                    </span>
                  </>
                ),
              }))}
              onValueChange={(value) => setFilters({ status: value })}
            />
            <div className="flex items-center gap-2">
              <Checkbox
                id="billing-show-deleted"
                checked={showDeleted}
                onCheckedChange={(on) =>
                  setFilters({ showDeleted: on === true })
                }
              />
              <Label
                htmlFor="billing-show-deleted"
                title={t("billing_prices.filters.showDeletedHint")}
              >
                {t("billing_prices.filters.showDeleted")}
              </Label>
            </div>
            {!canManage && (
              <span className="text-xs text-muted-foreground">
                {t("billing_prices.readOnly")}
              </span>
            )}
            {canManage && selectedTargets.length > 0 && (
              <div className="ml-auto flex items-center gap-2">
                <span className="whitespace-nowrap text-sm text-muted-foreground">
                  {t("billing_prices.selection.count", {
                    count: selectedTargets.length,
                  })}
                </span>
                <Button
                  type="button"
                  size="default"
                  variant="default"
                  aria-label={t("billing_prices.bulk.editSelected", {
                    count: selectedTargets.length,
                  })}
                  onClick={() => setBulkOpen(true)}
                >
                  <Pencil className="size-4" />
                  {t("billing_prices.bulk.action")}
                </Button>
              </div>
            )}
          </div>
          <Card className="overflow-x-auto">
            <Table className="min-w-[1080px]">
              <TableHeader>
                <TableRow>
                  {canManage && (
                    <TableHead className="w-10">
                      <Checkbox
                        checked={selectionState(rowIds, selected)}
                        disabled={rowIds.length === 0}
                        aria-label={t("billing_prices.selection.all")}
                        onCheckedChange={(on) =>
                          selectTargets(rowIds, on === true)
                        }
                      />
                    </TableHead>
                  )}
                  <TableHead>{t("billing_prices.columns.target")}</TableHead>
                  <TableHead>{t("billing_prices.columns.metering")}</TableHead>
                  <TableHead>{t("billing_prices.columns.mode")}</TableHead>
                  <TableHead>{t("billing_prices.columns.unified")}</TableHead>
                  <TableHead>{t("billing_prices.columns.input")}</TableHead>
                  <TableHead>{t("billing_prices.columns.output")}</TableHead>
                  <TableHead>{t("billing_prices.columns.cacheRead")}</TableHead>
                  <TableHead>{t("billing_prices.columns.effective")}</TableHead>
                  <TableHead>{t("billing_prices.columns.status")}</TableHead>
                  <TableHead className="text-right">
                    {t("billing_prices.columns.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>{body()}</TableBody>
            </Table>
          </Card>
        </div>
      )}
      {editing && (
        <MeteringDialog
          target={editing}
          canManage={canManage}
          fallbackCurrency={workspaceCurrency(targets)}
          onClose={() => setEditing(null)}
          onSaved={() => setEditing(null)}
        />
      )}
      {historyTarget && (
        <PriceHistorySheet
          target={historyTarget}
          onClose={() => setHistoryTarget(null)}
        />
      )}
      {bulkOpen && selectedTargets.length > 0 && (
        <BulkEditDialog
          workspace={workspace}
          fallbackCurrency={workspaceCurrency(targets)}
          targets={selectedTargets}
          onClose={() => setBulkOpen(false)}
          onCompleted={() => setSelected(new Set())}
        />
      )}
    </ListPage>
  );
};
