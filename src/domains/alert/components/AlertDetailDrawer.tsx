import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { AlertStateBadge } from "@/domains/alert/components/AlertStateBadge";
import { alertHeadline } from "@/domains/alert/lib/alert-display";
import { alertDetailFields } from "@/domains/alert/lib/detail-fields";
import type { Alert } from "@/domains/alert/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { DetailFields } from "@/foundation/scene/DetailFields";

type Props = {
  alert: Alert | null;
  onClose: () => void;
};

/** Everything the API keeps about one alert: labels, annotations, times, source. */
export const AlertDetailDrawer = ({ alert, onClose }: Props) => (
  <Sheet
    open={alert !== null}
    onOpenChange={(open) => {
      if (!open) onClose();
    }}
  >
    <SheetContent
      side="right"
      className="flex w-[640px] flex-col sm:max-w-[640px]"
    >
      {alert && <AlertDetail alert={alert} />}
    </SheetContent>
  </Sheet>
);

const AlertDetail = ({ alert }: { alert: Alert }) => {
  const { t } = useTranslation();
  const { title, summary, state } = alertHeadline(alert);
  return (
    <>
      <SheetHeader>
        <SheetTitle className="flex flex-wrap items-center gap-3">
          {title}
          <AlertStateBadge state={state} />
        </SheetTitle>
        <SheetDescription>
          {summary || t("alerts.detail.noSummary")}
        </SheetDescription>
      </SheetHeader>
      <ScrollArea className="-mx-6 flex-1 px-6">
        <div className="space-y-5 pb-6">
          {state === "stale" && (
            <p className="rounded-md border border-[var(--nt-stroke-notice-light)] bg-[var(--nt-fill-notice-light)] px-3 py-2 text-sm text-[var(--nt-text-colorful-notice)]">
              {t("alerts.detail.staleNotice")}
            </p>
          )}
          <DetailFields
            fields={alertDetailFields(alert)}
            record={alert}
            className="lg:grid-cols-2"
          />
        </div>
      </ScrollArea>
    </>
  );
};
