import { useShow } from "@refinedev/core";
import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DatasetCancelAction,
  DatasetCancelProvider,
  useDatasetDeleteConfirmation,
} from "@/domains/dataset/components/DatasetActions";
import { DatasetBuildState } from "@/domains/dataset/components/DatasetBuildState";
import { DatasetOverview } from "@/domains/dataset/components/DatasetOverview";
import { DatasetRequests } from "@/domains/dataset/components/DatasetRequests";
import {
  isBuiltinDataset,
  isReadyDataset,
  isUnfinished,
  shownStatus,
} from "@/domains/dataset/lib/dataset";
import { datasetHeaderFields } from "@/domains/dataset/lib/detail-fields";
import { datasetPhases } from "@/domains/dataset/lib/phases";
import type { Dataset } from "@/domains/dataset/types";
import { Loader } from "@/foundation/components/Loader";
import { useTranslation } from "@/foundation/lib/i18n";
import { displayName } from "@/foundation/role/display-name";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import { DetailFields } from "@/foundation/scene/DetailFields";
import {
  detailTabsListClassName,
  detailTabTriggerClassName,
} from "@/foundation/scene/detail-tabs";
import { MetadataTimestampMeta } from "@/foundation/scene/MetadataTimestampMeta";
import { ShowPage } from "@/foundation/scene/ShowPage";

const POLL_MS = 3_000;

export const DatasetsShow = () => {
  const { t } = useTranslation();
  const deleteConfirmation = useDatasetDeleteConfirmation();
  const {
    query: { data, isLoading },
  } = useShow<Dataset>({
    queryOptions: {
      refetchInterval: (latest) =>
        latest?.data && isUnfinished(latest.data) ? POLL_MS : false,
    },
  });
  const record = data?.data;

  if (isLoading) return <Loader className="h-4 text-primary" />;
  if (!record) return <div>{t("pages.error.notFound")}</div>;

  return (
    <DatasetCancelProvider>
      <ShowPage
        record={record}
        showCurrentBreadcrumb={false}
        canEdit={false}
        canDelete={!isBuiltinDataset(record)}
        deleteConfirmation={deleteConfirmation}
        extraActions={() => <DatasetCancelAction dataset={record} />}
      >
        <ShowPage.ObjectHeader
          title={displayName(record.metadata)}
          status={
            <PhaseStatus status={shownStatus(record)} phases={datasetPhases} />
          }
          description={
            <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
              <DetailFields
                inline
                fields={datasetHeaderFields}
                record={record}
              />
              <MetadataTimestampMeta metadata={record.metadata} />
            </span>
          }
        />
        {isReadyDataset(record) ? (
          <ReadyTabs dataset={record} />
        ) : (
          <div className="mt-4">
            <DatasetBuildState dataset={record} />
          </div>
        )}
      </ShowPage>
    </DatasetCancelProvider>
  );
};

const ReadyTabs = ({ dataset }: { dataset: Dataset }) => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "requests" ? "requests" : "overview";

  return (
    <Tabs value={tab} onValueChange={(value) => setParams({ tab: value })}>
      <TabsList className={detailTabsListClassName}>
        <TabsTrigger value="overview" className={detailTabTriggerClassName}>
          {t("datasets.tabs.overview")}
        </TabsTrigger>
        <TabsTrigger value="requests" className={detailTabTriggerClassName}>
          {t("datasets.tabs.requests")}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="overview" className="mt-0 pt-4">
        <DatasetOverview dataset={dataset} />
      </TabsContent>
      {/* Stays mounted: its first page is read at once, and the page and the
          open request survive a visit to the overview. */}
      <TabsContent
        value="requests"
        forceMount
        hidden={tab !== "requests"}
        className="mt-0 pt-4"
      >
        <DatasetRequests dataset={dataset} />
      </TabsContent>
    </Tabs>
  );
};
