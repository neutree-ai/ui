import { useNotification } from "@refinedev/core";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { LoadingIcon } from "@/components/ui/loading";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useBillingToday,
  useBillingWrites,
  useDefaultDate,
  usePriceVersions,
} from "@/domains/billing/hooks/use-billing";
import {
  versionBlockedReason,
  versionRowView,
} from "@/domains/billing/lib/billing-display";
import { billingErrorMessage } from "@/domains/billing/lib/billing-errors";
import { dateError, todayBound } from "@/domains/billing/lib/price-form";
import type { BillingTarget } from "@/domains/billing/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import Timestamp from "@/foundation/role/Timestamp";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { DateTextField } from "./DateTextField";
import { PriceSummary } from "./PriceSummary";

const DisablePriceDialog = ({
  target,
  onClose,
}: {
  target: BillingTarget;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  const { open: notify } = useNotification();
  const { disablePrice } = useBillingWrites();
  const today = useBillingToday();
  const [date, setDate] = useDefaultDate(today);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const bound = todayBound(today);
  const error = checked ? dateError(date, bound) : undefined;

  const confirm = async () => {
    if (dateError(date, bound)) {
      setChecked(true);
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      const version = await disablePrice(target, date);
      notify?.({
        type: "success",
        message: t("billing_prices.disable.saved", {
          version: version.version,
        }),
      });
      onClose();
    } catch (cause) {
      setSaveError(
        billingErrorMessage(t, cause, "billing_prices.disable.failed"),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("billing_prices.disable.title")}</DialogTitle>
          <DialogDescription>
            {t("billing_prices.disable.description")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="billing-disable-date">
            {t("billing_prices.drawer.effectiveFrom")}
          </Label>
          <DateTextField
            id="billing-disable-date"
            value={date}
            today={today}
            min={today}
            invalid={!!error}
            onChange={setDate}
          />
          {error && <p className="text-sm text-destructive">{t(error)}</p>}
          <p className="text-xs text-muted-foreground">
            {t("billing_prices.disable.dateHint")}
          </p>
        </div>
        {saveError && (
          <Alert variant="destructive">
            <AlertDescription>{saveError}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("buttons.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={saving}
            onClick={confirm}
          >
            {saving && <LoadingIcon className="mr-2" />}
            {t("billing_prices.disable.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** A target's versions, newest first, with the one in force highlighted. */
export const PriceHistory = ({
  target,
  canManage,
}: {
  target: BillingTarget;
  canManage: boolean;
}) => {
  const { t } = useTranslation();
  const { data, isLoading, error, refetch } = usePriceVersions(target);
  const [disabling, setDisabling] = useState(false);
  const rows = (data ?? []).map(versionRowView);
  // Disabling adds a version too, so it is blocked like a price.
  const blocked = versionBlockedReason(target, canManage);

  return (
    <div className="space-y-2 px-2 py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">
          {t("billing_prices.history.title")}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!!blocked}
          title={blocked ? t(blocked) : undefined}
          onClick={() => setDisabling(true)}
        >
          {t("billing_prices.actions.disable")}
        </Button>
      </div>
      {isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : error ? (
        <EmptyState className="space-y-2">
          <div>
            {billingErrorMessage(t, error, "billing_prices.loadFailed")}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
          >
            {t("billing_prices.retry")}
          </Button>
        </EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState variant="inline">
          {t("billing_prices.history.empty")}
        </EmptyState>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("billing_prices.history.version")}</TableHead>
              <TableHead>{t("billing_prices.history.effectiveFrom")}</TableHead>
              <TableHead>{t("billing_prices.history.price")}</TableHead>
              <TableHead>{t("billing_prices.history.state")}</TableHead>
              <TableHead>{t("billing_prices.history.createdAt")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={row.version}
                aria-current={row.current || undefined}
                className={cn(
                  row.current && "bg-[var(--nt-fill-outstanding-thin)]",
                )}
              >
                <TableCell className="whitespace-nowrap">
                  v{row.version}
                  {row.current && (
                    <span className="ml-2 text-xs font-medium text-[var(--nt-text-colorful-positive)]">
                      {t("billing_prices.history.current")}
                    </span>
                  )}
                </TableCell>
                <TableCell>{row.effectiveFrom}</TableCell>
                <TableCell>
                  {row.price ? (
                    <PriceSummary price={row.price} />
                  ) : (
                    <EmptyValue />
                  )}
                </TableCell>
                <TableCell>
                  {row.disabled
                    ? t("billing_prices.history.disabled")
                    : t("billing_prices.history.enabled")}
                </TableCell>
                <TableCell>
                  <Timestamp timestamp={row.createdAt} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {disabling && (
        <DisablePriceDialog
          target={target}
          onClose={() => setDisabling(false)}
        />
      )}
    </div>
  );
};
