import { useShow } from "@refinedev/core";
import { WebhookDeliveryHelp } from "@/domains/alert-receiver/components/WebhookDeliveryHelp";
import {
  alertReceiverHeaderFields,
  alertReceiverRoutingFields,
  alertReceiverWebhookFields,
} from "@/domains/alert-receiver/lib/detail-fields";
import { alertReceiverPhases } from "@/domains/alert-receiver/lib/phases";
import type { AlertReceiver } from "@/domains/alert-receiver/types";
import { Loader } from "@/foundation/components/Loader";
import { useTranslation } from "@/foundation/lib/i18n";
import { displayName } from "@/foundation/role/display-name";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import { DetailFields } from "@/foundation/scene/DetailFields";
import { MetadataTimestampMeta } from "@/foundation/scene/MetadataTimestampMeta";
import { ShowPage } from "@/foundation/scene/ShowPage";

export const AlertReceiversShow = () => {
  const { t } = useTranslation();
  const {
    query: { data, isLoading },
  } = useShow<AlertReceiver>();
  const record = data?.data;

  if (isLoading) {
    return <Loader className="h-4 text-primary" />;
  }

  if (!record) {
    return <div>{t("pages.error.notFound")}</div>;
  }

  return (
    <ShowPage record={record}>
      <ShowPage.ObjectHeader
        title={displayName(record.metadata)}
        status={
          <PhaseStatus status={record.status} phases={alertReceiverPhases} />
        }
        description={
          <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
            <DetailFields
              inline
              fields={alertReceiverHeaderFields}
              record={record}
            />
            <MetadataTimestampMeta metadata={record.metadata} />
          </span>
        }
      />
      <div className="mt-4 space-y-3">
        <ShowPage.Section title={t("alert_receivers.sections.webhook")}>
          <DetailFields fields={alertReceiverWebhookFields} record={record} />
          <div className="mt-5">
            <WebhookDeliveryHelp />
          </div>
        </ShowPage.Section>
        <ShowPage.Section title={t("alert_receivers.sections.routing")}>
          <DetailFields fields={alertReceiverRoutingFields} record={record} />
        </ShowPage.Section>
      </div>
    </ShowPage>
  );
};
