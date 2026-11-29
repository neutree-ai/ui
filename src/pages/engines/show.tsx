import { useShow } from "@refinedev/core";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { ValueSchemaTable } from "@/domains/engine/components/ValueSchemaTable";
import { engineHeaderFields } from "@/domains/engine/lib/detail-fields";
import { engineShowView } from "@/domains/engine/lib/engine-display-show";
import { enginePhases } from "@/domains/engine/lib/engine-phase";
import type { Engine } from "@/domains/engine/types";
import { Link } from "@/foundation/components/Link";
import { Loader } from "@/foundation/components/Loader";
import { cn } from "@/foundation/lib/utils";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import { DetailFields } from "@/foundation/scene/DetailFields";
import { MetadataTimestampMeta } from "@/foundation/scene/MetadataTimestampMeta";
import { ShowPage } from "@/foundation/scene/ShowPage";

export const EnginesShow = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const versionFromQuery = searchParams.get("version");
  const {
    query: { data, isLoading },
  } = useShow<Engine>({});
  const record = data?.data;

  if (isLoading) {
    return <Loader className="h-4 text-primary" />;
  }

  if (!record) {
    return <div>{t("pages.error.notFound")}</div>;
  }

  const view = engineShowView(record, versionFromQuery);
  const { selected } = view;
  const showVersionList = view.versionList.length > 0;

  return (
    <ShowPage
      record={record}
      canDelete={false}
      canEdit={false}
      showCurrentBreadcrumb={false}
    >
      <ShowPage.ObjectHeader
        title={view.name}
        status={
          view.showsStatus ? (
            <PhaseStatus status={record.status} phases={enginePhases} />
          ) : undefined
        }
        description={
          <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
            <DetailFields inline fields={engineHeaderFields} record={record} />
            <MetadataTimestampMeta metadata={record.metadata} />
          </span>
        }
      />
      <div className="mt-4 space-y-3">
        <ShowPage.Section title={t("engines.fields.supportedTasks")}>
          <div className="flex flex-wrap gap-1.5">
            {view.tasks.map((task) => (
              <Badge key={task} variant="outline">
                {task}
              </Badge>
            ))}
          </div>
        </ShowPage.Section>
        <ShowPage.Section
          title={t("common.fields.versions")}
          // A single version has no list to scan; name it instead of leaving
          // the schema unattributed.
          description={
            !showVersionList && selected ? (
              <code className="font-mono">{selected.version}</code>
            ) : undefined
          }
        >
          <div
            className={
              showVersionList
                ? // Master-detail. The page owns the scroll (no nested scroll
                  // area inside the section), so the version column sticks
                  // instead of the card being capped.
                  "flex flex-col gap-4 md:flex-row"
                : undefined
            }
          >
            {showVersionList && (
              <nav
                aria-label={t("engines.versions.all")}
                // `-top-1` cancels ShowPage's 4px scroll padding so the list
                // sticks level with the schema toolbar beside it.
                className="flex flex-wrap content-start gap-1 md:sticky md:-top-1 md:max-h-[calc(100vh-11rem)] md:w-[260px] md:shrink-0 md:flex-col md:flex-nowrap md:self-start md:overflow-auto md:pr-1"
              >
                {view.versionList.map((item) => (
                  <Link
                    key={item.version}
                    href={item.href}
                    aria-current={item.current ? "true" : undefined}
                    className={cn(
                      "flex flex-wrap items-start gap-2 rounded-[var(--nt-radius-input)] border border-transparent px-2 py-1.5 transition-colors hover:bg-muted/60",
                      item.current &&
                        "border-[var(--nt-stroke-outstanding-light)] bg-[var(--nt-fill-outstanding-light)]",
                    )}
                  >
                    <code className="min-w-0 flex-1 break-all font-mono text-xs leading-5 text-[var(--nt-text-neutral-primary)]">
                      {item.version}
                    </code>
                    {item.latest && (
                      <Badge
                        variant="default"
                        className="mt-0.5 px-1.5 py-0 text-[10px] leading-4"
                      >
                        {t("engines.versions.latest")}
                      </Badge>
                    )}
                  </Link>
                ))}
              </nav>
            )}
            {selected && (
              <div className="min-w-0 md:flex-1">
                <ShowPage.Row title={t("engines.fields.valuesSchema")}>
                  <ValueSchemaTable
                    key={selected.version}
                    schema={selected.valuesSchema}
                  />
                </ShowPage.Row>
              </div>
            )}
          </div>
        </ShowPage.Section>
      </div>
    </ShowPage>
  );
};
