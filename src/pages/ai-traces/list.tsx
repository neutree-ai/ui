import { useList, useParsed } from "@refinedev/core";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  presetWindow,
  refreshedWindow,
  type TraceWindow,
} from "@/domains/ai-traces/lib/time-window";
import { ApiKeyLabel } from "@/domains/api-key/components/ApiKeyLabel";
import {
  type AITrace,
  type AITraceFilterParams,
  fetchAITraceFilterOptions,
  fetchAITraces,
  isAITraceForbidden,
} from "@/foundation/ai-traces/ai-traces";
import { Loader } from "@/foundation/components/Loader";
import { ALL_WORKSPACES } from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import Timestamp from "@/foundation/role/Timestamp";
import { formatTokens } from "@/foundation/role/unit";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { ListPage } from "@/foundation/scene/ListPage";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { LogForwardingButton } from "./components/LogForwardingButton";
import { StatusCodeFilter } from "./components/StatusCodeFilter";
import { TraceDetailDrawer } from "./components/TraceDetailDrawer";
import { TraceExportButton } from "./components/TraceExportButton";
import { TraceNameFilter } from "./components/TraceNameFilter";
import { TraceStatsChart } from "./components/TraceStatsChart";
import { TraceTimeRangePicker } from "./components/TraceTimeRangePicker";
import { StatusBadge } from "./status";

const LIMIT = 50;

export const AITracesList = () => {
  const { t } = useTranslation();
  const { params } = useParsed();
  const workspace = (params?.workspace as string) ?? "";
  // "All workspaces" aggregates traces across workspaces, so show a workspace
  // column to disambiguate rows (it is redundant on a single-workspace view).
  const isAllWorkspaces = workspace === ALL_WORKSPACES;
  const colSpan = isAllWorkspaces ? 12 : 11;

  const [endpointName, setEndpointName] = useState("");
  const [endpointType, setEndpointType] = useState<string>("");
  const [status, setStatus] = useState<string>("");
  const [model, setModel] = useState("");
  // Pre-fill the api-key filter from ?api_key_id=… so the API-key detail page's
  // "view call logs" link lands here scoped to that key.
  const [apiKeyId, setApiKeyId] = useState<string>(
    () => (params?.api_key_id as string) ?? "",
  );
  const [finishReason, setFinishReason] = useState<string>("");
  const [timeWindow, setTimeWindow] = useState<TraceWindow>(() =>
    presetWindow({ days: 7 }),
  );
  const scoped = Boolean(
    endpointName || endpointType || status || model || apiKeyId || finishReason,
  );
  const [selected, setSelected] = useState<AITrace | null>(null);

  // Workspace's API keys — for both the filter dropdown and id→name resolution
  // in the table cell.
  const { data: keysData } = useList<{
    id: string;
    metadata?: { name?: string; display_name?: string };
    spec?: { description?: string };
  }>({
    resource: "api_keys",
    pagination: { mode: "off" },
    meta: { workspace },
    queryOptions: { enabled: Boolean(workspace) },
  });
  const keys = keysData?.data ?? [];
  const keysById = new Map(keys.map((key) => [key.id, key]));

  // What the closed control shows: the key's name, one line. The description
  // stays in the list, where there is room for it.
  const selectedKey = keys.find((key) => key.id === apiKeyId);

  const { start, end } = timeWindow;

  // What the endpoint and model filters suggest: the names found in the
  // window's traces. Suggestions only — a failed request leaves the filters
  // usable by typing, so its error is not shown.
  const optionArgs = {
    workspace,
    start,
    end,
    endpoint_type: endpointType || undefined,
  };
  const { data: filterOptions } = useQuery({
    queryKey: ["ai-trace-filter-options", optionArgs],
    queryFn: ({ signal }) => fetchAITraceFilterOptions(optionArgs, signal),
    enabled: Boolean(workspace),
    retry: false,
  });
  // Endpoint names are unique only within a type, so each option shows its type.
  const endpointOptions = (filterOptions?.endpoints ?? []).map((endpoint) => ({
    name: endpoint.name,
    tag: endpoint.type,
  }));
  const modelOptions = (filterOptions?.models ?? []).map((name) => ({ name }));
  const truncatedNotice = t("ai_traces.filters.optionsTruncated");

  // Scope, window and filters of the current view — the list pages through
  // them and the export downloads them.
  const filterArgs: AITraceFilterParams = {
    workspace,
    endpoint_name: endpointName || undefined,
    endpoint_type: endpointType || undefined,
    status: status || undefined,
    model: model || undefined,
    api_key_id: apiKeyId || undefined,
    finish_reason: finishReason || undefined,
    start,
    end,
  };
  const queryArgs = { ...filterArgs, limit: LIMIT };

  const queryClient = useQueryClient();
  const {
    data,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    error,
    refetch,
  } = useInfiniteQuery({
    queryKey: ["ai-traces", queryArgs],
    queryFn: ({ pageParam, signal }) =>
      fetchAITraces(
        { ...queryArgs, before: pageParam as string | undefined },
        signal,
      ),
    // The list endpoint returns `next_before` (the last row's timestamp) as the
    // cursor for the next, strictly-older page; empty means no more records.
    getNextPageParam: (lastPage) => lastPage.next_before || undefined,
    enabled: Boolean(workspace),
    // A 403 will not change on retry; show the permission message at once.
    retry: (failureCount, error) =>
      !isAITraceForbidden(error) && failureCount < 3,
  });

  // A moved preset window is a new query key for the list, stats and
  // options, so only an unchanged window needs refetching.
  const handleRefresh = () => {
    const next = refreshedWindow(timeWindow);
    if (next !== timeWindow) {
      setTimeWindow(next);
      return;
    }
    refetch();
    queryClient.invalidateQueries({ queryKey: ["ai-trace-stats"] });
    queryClient.invalidateQueries({ queryKey: ["ai-trace-filter-options"] });
  };

  const items = data?.pages.flatMap((p) => p.items) ?? [];

  // Infinite scroll: load the next page when the sentinel near the bottom of
  // the list scrolls into view.
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Without trace-read permission every part of the page would be empty, so
  // say why once instead of rendering the chart, filters and table.
  if (isAITraceForbidden(error)) {
    return (
      <ListPage
        title={t("ai_traces.title")}
        canCreate={false}
        breadcrumb={false}
      >
        <EmptyState variant="page">{t("ai_traces.forbidden")}</EmptyState>
      </ListPage>
    );
  }

  return (
    <ListPage
      title={t("ai_traces.title")}
      canCreate={false}
      breadcrumb={false}
      extra={
        <div className="flex items-center gap-2">
          <LogForwardingButton />
          <TraceExportButton params={filterArgs} />
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isFetching}
          >
            <RefreshCw className={cn("size-4", isFetching && "animate-spin")} />
            {t("ai_traces.refresh")}
          </Button>
        </div>
      }
    >
      {!scoped && (
        <TraceStatsChart workspace={workspace} start={start} end={end} />
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2 [&>button]:h-8 [&_input]:h-8 [&_[role=combobox]]:h-8">
        <TraceTimeRangePicker
          className="h-8"
          value={timeWindow}
          onChange={setTimeWindow}
        />
        <TraceNameFilter
          className="w-[200px]"
          data-testid="endpoint-filter"
          label={t("ai_traces.filters.endpoint")}
          allLabel={t("ai_traces.filters.allEndpoints")}
          searchPlaceholder={t("ai_traces.filters.endpointSearch")}
          options={endpointOptions}
          notice={
            filterOptions?.endpoints_truncated ? truncatedNotice : undefined
          }
          value={endpointName}
          onChange={setEndpointName}
        />
        <Select
          value={endpointType || "all"}
          onValueChange={(v) => setEndpointType(v === "all" ? "" : v)}
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder={t("ai_traces.filters.endpointType")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              {t("ai_traces.filters.allTypes")}
            </SelectItem>
            <SelectItem value="endpoint">endpoint</SelectItem>
            <SelectItem value="external-endpoint">external-endpoint</SelectItem>
          </SelectContent>
        </Select>
        <StatusCodeFilter value={status} onChange={setStatus} />
        <TraceNameFilter
          className="w-[200px]"
          data-testid="model-filter"
          label={t("ai_traces.filters.model")}
          allLabel={t("ai_traces.filters.allModels")}
          searchPlaceholder={t("ai_traces.filters.modelSearch")}
          options={modelOptions}
          notice={filterOptions?.models_truncated ? truncatedNotice : undefined}
          value={model}
          onChange={setModel}
        />
        <Select
          value={apiKeyId || "all"}
          onValueChange={(v) => setApiKeyId(v === "all" ? "" : v)}
        >
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder={t("ai_traces.filters.apiKey")}>
              {/* The control always has a value — "all" is the no-filter
                  entry — so what it shows is spelled out rather than left to
                  the selected item's own markup, which is two lines tall. */}
              <ApiKeyLabel
                variant="inline"
                name={
                  apiKeyId
                    ? (selectedKey?.metadata?.name ?? apiKeyId)
                    : t("ai_traces.filters.allApiKeys")
                }
                displayName={
                  apiKeyId ? selectedKey?.metadata?.display_name : null
                }
              />
            </SelectValue>
          </SelectTrigger>
          {/* The list stops growing at the cap, and each item's text may
              shrink so a long description clips instead of widening it. */}
          <SelectContent className="max-w-[360px]">
            <SelectItem value="all">
              {t("ai_traces.filters.allApiKeys")}
            </SelectItem>
            {keys.map((k) => (
              <SelectItem
                key={k.id}
                value={k.id}
                className="[&>span:last-child]:min-w-0"
              >
                <ApiKeyLabel
                  name={k.metadata?.name ?? k.id}
                  displayName={k.metadata?.display_name}
                  description={k.spec?.description}
                />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={finishReason || "all"}
          onValueChange={(v) => setFinishReason(v === "all" ? "" : v)}
        >
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder={t("ai_traces.filters.finishReason")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              {t("ai_traces.filters.allFinishReasons")}
            </SelectItem>
            <SelectItem value="stop">stop</SelectItem>
            <SelectItem value="length">length</SelectItem>
            <SelectItem value="tool_calls">tool_calls</SelectItem>
            <SelectItem value="content_filter">content_filter</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {error ? (
        <div className="text-sm text-destructive mb-2">
          {(error as Error).message}
        </div>
      ) : null}

      <div className="border rounded-md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[180px]">
                {t("ai_traces.columns.time")}
              </TableHead>
              {isAllWorkspaces && (
                <TableHead className="w-[140px]">
                  {t("ai_traces.columns.workspace")}
                </TableHead>
              )}
              <TableHead>{t("ai_traces.columns.endpoint")}</TableHead>
              <TableHead className="w-[120px]">
                {t("ai_traces.columns.app")}
              </TableHead>
              <TableHead>{t("ai_traces.columns.model")}</TableHead>
              <TableHead>{t("ai_traces.routing.target")}</TableHead>
              <TableHead className="w-[90px]">
                {t("ai_traces.columns.status")}
              </TableHead>
              <TableHead className="w-[140px]">
                {t("ai_traces.columns.apiKey")}
              </TableHead>
              <TableHead className="w-[90px] text-right">
                {t("ai_traces.columns.tokens")}
              </TableHead>
              <TableHead className="w-[90px] text-right">
                {t("ai_traces.columns.throughput")}
              </TableHead>
              <TableHead className="w-[90px] text-right">
                {t("ai_traces.columns.duration")}
              </TableHead>
              <TableHead className="w-[110px]">
                {t("ai_traces.columns.finishReason")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && (
              <TableRow>
                <TableCell colSpan={colSpan} className="text-center py-12">
                  <Loader className="mx-auto w-8 text-muted-foreground" />
                </TableCell>
              </TableRow>
            )}
            {!isLoading && items.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={colSpan}
                  className="text-center py-12 text-muted-foreground"
                >
                  {t("ai_traces.empty")}
                </TableCell>
              </TableRow>
            )}
            {items.map((row) => (
              <TableRow
                // request_id is unique only within a workspace; the All view
                // mixes workspaces, so qualify the key to avoid collisions.
                key={`${row.workspace}/${row.request_id}`}
                className="cursor-pointer hover:bg-muted/50"
                onClick={() => setSelected(row)}
              >
                <TableCell className="font-mono text-xs">
                  <Timestamp
                    timestamp={row.time}
                    format="YYYY-MM-DD HH:mm:ss"
                  />
                </TableCell>
                {isAllWorkspaces && (
                  <TableCell className="text-sm truncate max-w-[140px]">
                    {row.workspace || <EmptyValue />}
                  </TableCell>
                )}
                <TableCell>
                  <div className="text-sm">
                    {row.endpoint_name || <EmptyValue />}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {row.endpoint_type || ""}
                  </div>
                </TableCell>
                <TableCell className="text-sm">
                  {userAgentToApp(row.user_agent) || <EmptyValue />}
                </TableCell>
                <TableCell className="text-sm">
                  {row.request_model || row.response_model || <EmptyValue />}
                </TableCell>
                <TableCell className="text-sm">
                  {row.upstream || row.upstream_model ? (
                    <>
                      <div>{row.upstream || <EmptyValue />}</div>
                      <div className="text-xs text-muted-foreground">
                        {row.upstream_model || <EmptyValue />}
                      </div>
                    </>
                  ) : (
                    <EmptyValue />
                  )}
                </TableCell>
                <TableCell>
                  <StatusBadge status={row.response_status} />
                </TableCell>
                <TableCell className="max-w-[140px] text-sm">
                  <ApiKeyLabel
                    name={keysById.get(row.api_key_id ?? "")?.metadata?.name}
                    displayName={
                      keysById.get(row.api_key_id ?? "")?.metadata?.display_name
                    }
                    description={
                      keysById.get(row.api_key_id ?? "")?.spec?.description
                    }
                  />
                </TableCell>
                {/* Readings stay on one line: a wrapped value lifts its row
                    out of the grid and reads as a second format in the same
                    column. Tok/s names its unit in the header and leaves it
                    out of the cells, so a longer reading widens the column
                    instead of breaking inside it. */}
                <TableCell className="text-right font-mono text-xs whitespace-nowrap">
                  {formatTokens(row.total_tokens) ?? <EmptyValue />}
                </TableCell>
                <TableCell className="text-right font-mono text-xs whitespace-nowrap">
                  {formatThroughput(row.completion_tokens, row.duration_ms)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs whitespace-nowrap">
                  {formatDuration(row.duration_ms)}
                </TableCell>
                <TableCell className="text-xs font-mono">
                  {row.finish_reason || <EmptyValue />}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {hasNextPage && (
        <div ref={loadMoreRef} className="flex justify-center py-4">
          {isFetchingNextPage && (
            <Loader className="w-6 text-muted-foreground" />
          )}
        </div>
      )}

      <TraceDetailDrawer
        trace={selected}
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      />
    </ListPage>
  );
};

// userAgentToApp picks a short app label from the request's User-Agent — the
// SDK / client name when we recognise it, otherwise the leading token.
function userAgentToApp(ua?: string): string {
  if (!ua) return "";
  if (ua.startsWith("claude-cli")) return "Claude Code";
  if (ua.includes("claude.ai")) return "claude.ai";
  if (ua.includes("openai")) return "OpenAI SDK";
  if (ua.includes("anthropic")) return "Anthropic SDK";
  if (ua.includes("openrouter")) return "OpenRouter";
  const m = ua.match(/^[^/\s]+/);
  return m ? m[0] : ua.slice(0, 24);
}

// formatThroughput renders completion tokens per second as "X.X". The unit is
// the column header's job; repeating "tok/s" in every row is what pushed the
// larger readings past the width the column allows.
function formatThroughput(
  completionTokens?: number,
  durationMs?: number,
): React.ReactNode {
  if (completionTokens == null || !durationMs) {
    return <EmptyValue />;
  }
  const tps = completionTokens / (durationMs / 1000);
  return tps.toFixed(1);
}

// formatDuration renders the request duration in seconds with 2 decimals.
function formatDuration(durationMs?: number): React.ReactNode {
  if (durationMs == null) {
    return <EmptyValue />;
  }
  return `${(durationMs / 1000).toFixed(2)} s`;
}
