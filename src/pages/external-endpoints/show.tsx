import { useNavigation, useShow } from "@refinedev/core";
import { ChevronRight } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EndpointAccessSummary } from "@/domains/endpoint/components/EndpointAccessSummary";
import CurlExample from "@/domains/external-endpoint/components/CurlExample";
import ExternalEndpointMonitor, {
  ExternalEndpointMonitorLink,
} from "@/domains/external-endpoint/components/ExternalEndpointMonitor";
import FailedUpstreamAlert from "@/domains/external-endpoint/components/FailedUpstreamAlert";
import ModelRouteDetails from "@/domains/external-endpoint/components/ModelRouteDetails";
import { externalEndpointHeaderFields } from "@/domains/external-endpoint/lib/detail-fields";
import { externalEndpointShowView } from "@/domains/external-endpoint/lib/external-endpoint-display-show";
import {
  externalEndpointPhases,
  upstreamPhases,
} from "@/domains/external-endpoint/lib/phases";
import { UPSTREAM_PROTOCOL_LABEL_KEYS } from "@/domains/external-endpoint/lib/upstream-protocols";
import type { ExternalEndpoint } from "@/domains/external-endpoint/types";
import { Loader } from "@/foundation/components/Loader";
import { useTranslation } from "@/foundation/lib/i18n";
import { resolveExternalModelSource } from "@/foundation/model-reference/model-source";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import { DetailFields } from "@/foundation/scene/DetailFields";
import {
  detailTabsListClassName,
  detailTabTriggerClassName,
} from "@/foundation/scene/detail-tabs";
import { MetadataTimestampMeta } from "@/foundation/scene/MetadataTimestampMeta";
import { ShowPage } from "@/foundation/scene/ShowPage";
import { EmptyValue } from "@/foundation/type/EmptyValue";

export const ExternalEndpointsShow = () => {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "monitor" ? "monitor" : "overview";
  const selectTab = (value: string, model?: string) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("tab", value);
      if (model) next.set("model", model);
      return next;
    });
  const {
    query: { data, isLoading },
  } = useShow<ExternalEndpoint>();
  const record = data?.data;

  if (isLoading) {
    return <Loader className="h-4 text-primary" />;
  }

  if (!record) {
    return <div>{t("pages.error.notFound")}</div>;
  }

  const view = externalEndpointShowView(record);

  return (
    <ShowPage record={record} showCurrentBreadcrumb={false}>
      <Tabs
        value={tab}
        onValueChange={selectTab}
        className="flex h-full flex-col"
      >
        <ShowPage.ObjectHeader
          title={record.metadata.name}
          status={
            <PhaseStatus
              status={record.status}
              phases={externalEndpointPhases}
              hideWhenAbsent
            />
          }
          description={
            <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
              <DetailFields
                inline
                fields={externalEndpointHeaderFields}
                record={record}
              />
              {/* The URLs are long and only worth their space when asked for —
                  the same affordance the endpoint detail page uses. */}
              {view.serviceUrl && (
                <EndpointAccessSummary
                  serviceUrl={view.serviceUrl}
                  className="shrink-0"
                />
              )}
              <MetadataTimestampMeta metadata={record.metadata} />
            </span>
          }
        />

        <div className="relative">
          <TabsList className={detailTabsListClassName}>
            <TabsTrigger value="overview" className={detailTabTriggerClassName}>
              {t("common.tabs.basic")}
            </TabsTrigger>
            <TabsTrigger value="monitor" className={detailTabTriggerClassName}>
              {t("common.tabs.monitor")}
            </TabsTrigger>
          </TabsList>
          {/* Rides in the tab row so the deep link costs no vertical space. */}
          {tab === "monitor" && (
            <div className="absolute right-0 top-0 flex h-11 items-center">
              <ExternalEndpointMonitorLink record={record} />
            </div>
          )}
        </div>
        <TabsContent
          value="monitor"
          className="mt-0 flex-1 overflow-hidden pt-4"
        >
          <ExternalEndpointMonitor record={record} />
        </TabsContent>
        <TabsContent
          value="overview"
          className="mt-0 flex-1 overflow-auto pt-4"
        >
          {/* Same rhythm as the endpoint detail page: sections 12px apart,
              each one keeping ShowPage.Section's own 20px content padding and
              card radius instead of restating them tighter here. */}
          <div className="space-y-3">
            {view.routes.length ? (
              <ShowPage.Section
                title={t("external_endpoints.sections.virtualModels")}
              >
                <div className="space-y-3">
                  {view.routes.map((route) => (
                    <ModelRouteDetails
                      key={route.model}
                      onViewMonitoring={
                        view.monitorsRoutes
                          ? // ddu-override: the monitor tab opens filtered to this route's model
                            () => selectTab("monitor", route.model)
                          : undefined
                      }
                      route={route}
                      source={resolveExternalModelSource(
                        record.spec,
                        route.model,
                      )}
                      editUrl={navigation.editUrl(
                        "external_endpoints",
                        record.metadata.name,
                        { ...record.metadata, query: { model: route.model } },
                      )}
                      serviceUrl={view.serviceUrl}
                    />
                  ))}
                </div>
              </ShowPage.Section>
            ) : null}

            {view.upstreams.length > 0 && (
              <ShowPage.Section
                title={t("external_endpoints.sections.modelServices")}
              >
                <div className="divide-y divide-border/50">
                  {view.upstreams.map((upstream, index) => {
                    const { mappings, status } = upstream;
                    return (
                      <div key={index} className="py-4 first:pt-1 last:pb-1">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              {upstream.name}
                            </span>
                            <span className="rounded-md bg-background px-2 py-1 text-xs text-muted-foreground shadow-sm">
                              {upstream.internal
                                ? t(
                                    "external_endpoints.options.upstreamTypeInternal",
                                  )
                                : t(
                                    "external_endpoints.options.upstreamTypeExternal",
                                  )}
                            </span>
                            {status && (
                              <PhaseStatus
                                status={status}
                                phases={upstreamPhases}
                              />
                            )}
                          </div>
                        </div>
                        {upstream.failure && (
                          <FailedUpstreamAlert {...upstream.failure} />
                        )}
                        <p className="mt-2 break-all text-xs text-muted-foreground">
                          <span className="mr-2">
                            {upstream.internal
                              ? t("external_endpoints.fields.endpointRef")
                              : t("external_endpoints.fields.upstreamUrl")}
                          </span>
                          <code>{upstream.reference ?? <EmptyValue />}</code>
                        </p>
                        {upstream.supportedProtocols && (
                          <p className="mt-2 text-xs text-muted-foreground">
                            <span className="mr-2">
                              {t(
                                "external_endpoints.fields.supportedProtocols",
                              )}
                            </span>
                            {upstream.supportedProtocols.map((protocol) => (
                              <span
                                key={protocol}
                                className="mr-2 inline-block rounded bg-muted px-1.5 py-0.5 text-foreground"
                              >
                                {t(UPSTREAM_PROTOCOL_LABEL_KEYS[protocol])}
                              </span>
                            ))}
                          </p>
                        )}
                        <details className="group mt-3">
                          {/* Muted rather than primary: the primary-coloured
                              text in this section is a real link (the internal
                              endpoint name navigates), so a disclosure in the
                              same colour reads as another way off the page.
                              `-ml-2` cancels the px-2 so the chevron lines up
                              with the channel name and description above. */}
                          <summary className="-ml-2 flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                            <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90" />
                            <span className="group-open:hidden">
                              {t(
                                "external_endpoints.actions.viewModelMappings",
                              )}
                            </span>
                            <span className="hidden group-open:inline">
                              {t(
                                "external_endpoints.actions.hideModelMappings",
                              )}
                            </span>
                            {t("external_endpoints.messages.mappingSummary", {
                              upstream: t(
                                "external_endpoints.messages.mappingUpstreamCount",
                                { count: mappings.length },
                              ),
                              exposed: t(
                                "external_endpoints.messages.mappingExposedCount",
                                { count: upstream.exposedCount },
                              ),
                            })}
                          </summary>
                          {mappings.length ? (
                            <div className="mt-3 overflow-hidden rounded-md border">
                              <table className="w-full table-fixed text-left text-sm">
                                {/* Same header treatment as the shared table
                                    and the route tables above. */}
                                <thead className="bg-muted/80 text-xs text-muted-foreground">
                                  <tr>
                                    <th className="w-1/3 px-3 py-2 font-semibold">
                                      {t(
                                        "external_endpoints.fields.upstreamModelName",
                                      )}
                                    </th>
                                    <th className="px-3 py-2 font-semibold">
                                      {t(
                                        "external_endpoints.fields.virtualModel",
                                      )}
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y">
                                  {mappings.map((mapping) => (
                                    <tr key={mapping.upstreamModel}>
                                      <td className="break-all px-3 py-2 align-top font-mono text-xs">
                                        {mapping.upstreamModel}
                                      </td>
                                      <td className="px-3 py-2">
                                        <div className="flex flex-wrap gap-1.5">
                                          {mapping.exposedModels.map(
                                            (model) => (
                                              <code
                                                key={model}
                                                className="max-w-full break-all rounded bg-muted px-2 py-1 text-xs"
                                              >
                                                {model}
                                              </code>
                                            ),
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <p className="mt-2 text-sm text-muted-foreground">
                              {t("external_endpoints.messages.noModelMappings")}
                            </p>
                          )}
                        </details>
                      </div>
                    );
                  })}
                </div>
              </ShowPage.Section>
            )}

            {view.exampleServiceUrl && (
              <CurlExample
                serviceUrl={view.exampleServiceUrl}
                models={view.callableModels}
              />
            )}
          </div>
        </TabsContent>
      </Tabs>
    </ShowPage>
  );
};
