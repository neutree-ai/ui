import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTranslation } from "@/foundation/lib/i18n";
import { useOemConfig } from "@/foundation/oem-config/use-oem-config";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { ResourceForm } from "@/foundation/scene/ResourceForm";
import { useOemConfigForm } from "@/pages/oem-config/use-oem-config-form";

export function OemConfigShow() {
  const { oemConfig, isLoading, error, refetch } = useOemConfig();

  const { form, formFields } = useOemConfigForm({
    action: oemConfig ? "edit" : "create",
  });
  const { t } = useTranslation();

  // The list decides between create and edit; edit then loads the record. If
  // either read fails with nothing loaded, the blank form could overwrite the
  // stored config. A failed background refetch keeps the loaded form.
  const recordQuery = form.refineCore.query;
  const listFailed = Boolean(error) && !oemConfig;
  const recordFailed = Boolean(recordQuery?.isError) && !recordQuery?.data;

  if (isLoading) {
    return <Loader2 className="h-4 w-4 animate-spin" />;
  }

  if (listFailed || recordFailed) {
    return (
      <EmptyState role="alert" className="space-y-2">
        <div>{t("oem_configs.loadFailed")}</div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => (listFailed ? refetch() : recordQuery?.refetch())}
        >
          {t("oem_configs.buttons.retry")}
        </Button>
      </EmptyState>
    );
  }

  return (
    <div className="p-2 mx-auto space-y-2">
      <div>
        <p className="text-muted-foreground">{t("oem_configs.description")}</p>
      </div>

      <ResourceForm {...form} hideCancel>
        <Card>
          <CardHeader>
            <CardTitle>{t("oem_configs.fields.brandSettings")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">{formFields}</CardContent>
        </Card>
      </ResourceForm>
    </div>
  );
}
