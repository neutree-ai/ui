import { useNotification, useParsed } from "@refinedev/core";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EndpointKindBadge } from "@/domains/billing/components/EndpointKindBadge";
import { PriceDrawer } from "@/domains/billing/components/PriceDrawer";
import { PriceHistory } from "@/domains/billing/components/PriceHistory";
import { PriceSummary } from "@/domains/billing/components/PriceSummary";
import { TargetStatusBadge } from "@/domains/billing/components/TargetStatusBadge";
import {
  useBillingTargets,
  useBillingWrites,
} from "@/domains/billing/hooks/use-billing";
import {
  filterTargets,
  readUnpricedOnly,
  targetId,
  targetRowView,
  UNPRICED_PARAM,
  versionBlockedReason,
} from "@/domains/billing/lib/billing-display";
import { billingErrorMessage } from "@/domains/billing/lib/billing-errors";
import type { BillingTarget } from "@/domains/billing/types";
import { useHasWorkspacePermission } from "@/foundation/hooks/use-has-permission";
import { isValidWorkspace } from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { ListPage } from "@/foundation/scene/ListPage";
import { EmptyValue } from "@/foundation/type/EmptyValue";

const COLUMNS = 7;

export const BillingPricesList = () => {
  const { t } = useTranslation();
  const { open: notify } = useNotification();
  const { params } = useParsed();
  const workspace = (params?.workspace as string) ?? "";
  const concrete = isValidWorkspace(workspace);
  const [searchParams, setSearchParams] = useSearchParams();
  const unpricedOnly = readUnpricedOnly(searchParams);
  const [query, setQuery] = useState("");
  const [openHistory, setOpenHistory] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<BillingTarget | null>(null);
  const [switching, setSwitching] = useState<Set<string>>(() => new Set());

  const canManage =
    useHasWorkspacePermission("billing:manage", workspace, {
      enabled: concrete,
    }).allowed === true;
  const { data, isLoading, error, refetch } = useBillingTargets(
    workspace,
    concrete,
  );
  const { setMetering } = useBillingWrites();
  const targets = data ?? [];
  const rows = useMemo(
    () => filterTargets(data ?? [], query, unpricedOnly),
    [data, query, unpricedOnly],
  );

  const setUnpricedOnly = (on: boolean) =>
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (on) next.set(UNPRICED_PARAM, "1");
        else next.delete(UNPRICED_PARAM);
        return next;
      },
      { replace: true },
    );

  const toggle = (set: Set<string>, id: string, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  };

  const switchMetering = async (target: BillingTarget, enabled: boolean) => {
    const id = targetId(target);
    setSwitching((s) => toggle(s, id, true));
    try {
      await setMetering(target, enabled);
    } catch (cause) {
      notify?.({
        type: "error",
        message: billingErrorMessage(t, cause, "billing_prices.meteringFailed"),
      });
    } finally {
      setSwitching((s) => toggle(s, id, false));
    }
  };

  const body = () => {
    if (isLoading) {
      return Array.from({ length: 4 }, (_, i) => (
        <TableRow key={i}>
          <TableCell colSpan={COLUMNS}>
            <Skeleton className="h-5 w-full" />
          </TableCell>
        </TableRow>
      ));
    }
    if (error) {
      return (
        <TableRow>
          <TableCell colSpan={COLUMNS}>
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
          <TableCell colSpan={COLUMNS}>
            <EmptyState variant="page">
              {targets.length
                ? t("billing_prices.noMatch")
                : t("billing_prices.empty")}
            </EmptyState>
          </TableCell>
        </TableRow>
      );
    }
    return rows.flatMap((target) => {
      const row = targetRowView(target);
      const historyOpen = openHistory.has(row.id);
      const blocked = versionBlockedReason(target, canManage);
      const label = `${row.endpoint} / ${row.model ?? ""}`;
      return [
        <TableRow
          key={row.id}
          data-metered={row.metered}
          className={cn(
            // Cells set their own color, so the dimming targets them.
            !row.metered &&
              "bg-[var(--nt-fill-neutral-opaque-1)] [&>td]:text-[var(--nt-text-neutral-tertiary)]",
          )}
        >
          <TableCell className="whitespace-nowrap">
            <EndpointKindBadge kind={row.endpointKind} />
          </TableCell>
          <TableCell className="whitespace-nowrap font-medium">
            {row.endpoint}
          </TableCell>
          <TableCell className="whitespace-nowrap">
            {row.model ?? <EmptyValue />}
          </TableCell>
          <TableCell>
            <Switch
              checked={row.metered}
              disabled={!canManage || switching.has(row.id)}
              aria-label={t("billing_prices.meteringFor", { target: label })}
              title={canManage ? undefined : t("billing_prices.readOnly")}
              onCheckedChange={(on) => switchMetering(target, on)}
            />
          </TableCell>
          <TableCell>
            {row.price ? (
              <div className="space-y-0.5">
                <PriceSummary price={row.price} />
                <div className="text-xs text-muted-foreground">
                  {t("billing_prices.price.from", {
                    date: row.effectiveFrom,
                  })}
                </div>
              </div>
            ) : (
              <EmptyValue />
            )}
            {!row.metered && (
              <div className="text-xs">
                {t("billing_prices.notMeteredHint")}
              </div>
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
                variant={row.status === "unpriced" ? "default" : "outline"}
                disabled={!!blocked}
                title={blocked ? t(blocked) : undefined}
                onClick={() => setEditing(target)}
              >
                {row.price
                  ? t("billing_prices.actions.adjust")
                  : t("billing_prices.actions.configure")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="link"
                aria-expanded={historyOpen}
                onClick={() =>
                  setOpenHistory((s) => toggle(s, row.id, !historyOpen))
                }
              >
                {historyOpen
                  ? t("billing_prices.actions.hideHistory")
                  : t("billing_prices.actions.history")}
              </Button>
            </div>
          </TableCell>
        </TableRow>,
        historyOpen && (
          <TableRow key={`${row.id}-history`} className="hover:bg-transparent">
            <TableCell colSpan={COLUMNS} className="bg-muted/30">
              <PriceHistory target={target} canManage={canManage} />
            </TableCell>
          </TableRow>
        ),
      ];
    });
  };

  return (
    <ListPage
      resource="billing_prices"
      canCreate={false}
      hint={t("billing_prices.hint")}
    >
      {!concrete ? (
        <EmptyState variant="page">
          {t("billing_prices.pickWorkspace")}
        </EmptyState>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={query}
                placeholder={t("billing_prices.search")}
                aria-label={t("billing_prices.search")}
                className="pl-8"
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="billing-unpriced-only"
                checked={unpricedOnly}
                onCheckedChange={(on) => setUnpricedOnly(on === true)}
              />
              <Label
                htmlFor="billing-unpriced-only"
                title={t("billing_prices.unpricedOnlyHint")}
              >
                {t("billing_prices.unpricedOnly")}
              </Label>
            </div>
            {!canManage && (
              <span className="text-xs text-muted-foreground">
                {t("billing_prices.readOnly")}
              </span>
            )}
          </div>
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    {t("billing_prices.columns.endpointType")}
                  </TableHead>
                  <TableHead>{t("billing_prices.columns.endpoint")}</TableHead>
                  <TableHead>{t("billing_prices.columns.model")}</TableHead>
                  <TableHead>{t("billing_prices.columns.metering")}</TableHead>
                  <TableHead>{t("billing_prices.columns.price")}</TableHead>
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
        <PriceDrawer
          target={editing}
          onClose={() => setEditing(null)}
          onSaved={(target) =>
            setOpenHistory((s) => toggle(s, targetId(target), true))
          }
        />
      )}
    </ListPage>
  );
};
