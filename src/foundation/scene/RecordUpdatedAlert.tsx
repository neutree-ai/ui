import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/foundation/lib/i18n";
import { usePageReload } from "./page-reload";

/** Says that the record being edited has changed on the server, and offers to start over from it. */
export function RecordUpdatedAlert() {
  const { t } = useTranslation();
  const reload = usePageReload();

  return (
    <Alert variant="warning" data-testid="record-updated">
      <AlertTitle>{t("components.recordUpdated.title")}</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span>{t("components.recordUpdated.description")}</span>
        <Button type="button" variant="outline" size="sm" onClick={reload}>
          {t("components.recordUpdated.reload")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
