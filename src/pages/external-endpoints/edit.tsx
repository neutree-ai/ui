import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useExternalEndpointForm } from "@/domains/external-endpoint/hooks/use-external-endpoint-form";
import { Loader } from "@/foundation/components/Loader";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { ResourceForm } from "@/foundation/scene/ResourceForm";

export const ExternalEndpointsEdit = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const { form, metadataFields, specFields, submitBlocked } =
    useExternalEndpointForm({
      action: "edit",
      focusModel: searchParams.get("model") ?? undefined,
    });
  const { query } = form.refineCore;

  if (query?.isLoading) {
    return <Loader className="h-4 text-primary" />;
  }

  // Without a record the form would be blank and still offer Save. A failed
  // background refetch keeps the record, and so the form.
  if (!query?.data) {
    if (!query?.isError) {
      return <div>{t("pages.error.notFound")}</div>;
    }
    return (
      <EmptyState role="alert" className="space-y-2">
        <div>{t("external_endpoints.messages.loadFailed")}</div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => query.refetch()}
        >
          {t("external_endpoints.actions.retry")}
        </Button>
      </EmptyState>
    );
  }

  return (
    <ResourceForm {...form} submitBlocked={submitBlocked}>
      {metadataFields}
      {specFields}
    </ResourceForm>
  );
};
