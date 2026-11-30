import { syncSectionView } from "@/domains/identity-source/lib/identity-source-display-sync";
import type { IdentitySource } from "@/domains/identity-source/types";
import { useTranslation } from "@/foundation/lib/i18n";
import Timestamp from "@/foundation/role/Timestamp";
import { InfoHint } from "@/foundation/scene/InfoHint";
import { ShowPage } from "@/foundation/scene/ShowPage";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { IdentitySourceSyncNowButton } from "./IdentitySourceSyncNowButton";
import { SyncResultPill } from "./IdentitySourceSyncResult";

const time = (value: string | null) =>
  value ? <Timestamp timestamp={value} relative /> : <EmptyValue />;

/** Organization sync of an LDAP source: its schedule and the last outcome. */
export function IdentitySourceSyncSection({
  record,
}: {
  record: IdentitySource;
}) {
  const { t } = useTranslation();
  const view = syncSectionView(record);
  const { schedule, result, run } = view;

  return (
    <ShowPage.Section
      title={t("identity_sources.sections.orgSync")}
      actions={<IdentitySourceSyncNowButton record={record} />}
      data-testid="identity-source-sync-section"
    >
      {view.paused && (
        <p
          className="mb-5 text-sm text-muted-foreground"
          data-testid="identity-source-sync-paused"
        >
          {t("identity_sources.status.syncPaused")}
        </p>
      )}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
        <ShowPage.Row title={t("identity_sources.fields.syncEnabled")}>
          {t(view.stateKey)}
        </ShowPage.Row>
        <ShowPage.Row title={t("identity_sources.fields.syncSchedule")}>
          {schedule ? (
            t(schedule.key, { count: schedule.count })
          ) : (
            <EmptyValue />
          )}
        </ShowPage.Row>
        <ShowPage.Row title={t("identity_sources.fields.lastSyncResult")}>
          {result ? <SyncResultPill result={result} /> : <EmptyValue />}
        </ShowPage.Row>
        <ShowPage.Row title={t("identity_sources.fields.lastSuccess")}>
          {time(view.lastSuccess)}
        </ShowPage.Row>
      </div>
      {run ? (
        <div
          className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-4"
          data-testid="identity-source-last-sync"
        >
          <ShowPage.Row title={t("identity_sources.fields.syncRequestedAt")}>
            {time(run.requestedAt)}
          </ShowPage.Row>
          <ShowPage.Row title={t("identity_sources.fields.syncStartedAt")}>
            {time(run.startedAt)}
          </ShowPage.Row>
          <ShowPage.Row title={t("identity_sources.fields.syncFinishedAt")}>
            {time(run.finishedAt)}
          </ShowPage.Row>
          <div />
          <div className="lg:col-span-4">
            <div className="mb-2 flex items-center gap-1 text-sm text-muted-foreground">
              <span data-testid="identity-source-sync-counts-heading">
                {t("identity_sources.syncCounts.heading")}
              </span>
              <InfoHint label={t("identity_sources.syncCounts.hint")} />
            </div>
            <div className="grid grid-cols-3 gap-5 lg:grid-cols-6">
              {run.counts.map(({ key, value }) => (
                <ShowPage.SummaryItem
                  key={key}
                  label={t(`identity_sources.syncCounts.${key}`)}
                  value={
                    <span data-testid={`identity-source-sync-count-${key}`}>
                      {value}
                    </span>
                  }
                />
              ))}
            </div>
          </div>
          <div className="lg:col-span-4">
            <ShowPage.Row title={t("common.fields.message")}>
              <span className="whitespace-pre-wrap break-words">
                {run.message || <EmptyValue />}
              </span>
            </ShowPage.Row>
          </div>
        </div>
      ) : (
        <p
          className="mt-5 text-sm text-muted-foreground"
          data-testid="identity-source-sync-empty"
        >
          {t(view.emptyKey)}
        </p>
      )}
    </ShowPage.Section>
  );
}
