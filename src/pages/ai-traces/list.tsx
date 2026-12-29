import { useParsed } from "@refinedev/core";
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
  describeStreamState,
  describeTraceTokenCell,
  formatTraceThroughput,
  STREAM_STATE_OPTIONS,
} from "@/domains/ai-traces/lib/trace-display";
import {
  type AITrace,
  type AITraceFilterParams,
  fetchAITraceFilterOptions,
  fetchAITraces,
  isAITraceForbidden,
} from "@/foundation/ai-traces/ai-traces";
import { EndpointTypeFilter } from "@/foundation/ai-traces/EndpointTypeFilter";
import {
  endpointNameOptions,
  endpointTypeLabel,
} from "@/foundation/ai-traces/endpoint-type";
import { ApiKeyFilter } from "@/foundation/api-key-reference/ApiKeyFilter";
import { ApiKeyLabel } from "@/foundation/api-key-reference/ApiKeyLabel";
import { useApiKeys } from "@/foundation/api-key-reference/use-api-keys";
import { Loader } from "@/foundation/components/Loader";
import { ALL_WORKSPACES } from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { TimeRangePicker } from "@/foundation/role/TimeRangePicker";
import Timestamp from "@/foundation/role/Timestamp";
import {
  presetWindow,
  refreshedWindow,
  type TimeWindow,
} from "@/foundation/role/time-window";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { ListPage } from "@/foundation/scene/ListPage";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { SearchFilter } from "@/foundation/type/SearchFilter";
import { LogForwardingButton } from "./components/LogForwardingButton";
import { StatusCodeFilter } from "./components/StatusCodeFilter";
import { TraceDetailDrawer } from "./components/TraceDetailDrawer";
import { TraceExportButton } from "./components/TraceExportButton";
import { TraceStatsChart } from "./components/TraceStatsChart";
import { StatusBadge, StreamOutcomeBadge, TraceUsageBadge } from "./status";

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
  const [streamState, setStreamState] = useState<string>("");
  const [model, setModel] = useState("");
  // Pre-fill the api-key filter from ?api_key_id=… so the API-key detail page's
  // "view call logs" link lands here scoped to that key.
  const [apiKeyId, setApiKeyId] = useState<string>(
    () => (params?.api_key_id as string) ?? "",
  );
  const [finishReason, setFinishReason] = useState<string>("");
  const [timeWindow, setTimeWindow] = useState<TimeWindow>(() =>
    presetWindow({ days: 7 }),
  );
  const scoped = Boolean(
    endpointName ||
      endpointType ||
      status ||
      streamState ||
      model ||
      apiKeyId ||
      finishReason,
  );
  const [selected, setSelected] = useState<AITrace | null>(null);

  // Workspace's API keys — for both the filter dropdown and id→name resolution
  // in the table cell.
  const keys = useApiKeys(workspace);
  const keysById = new Map(keys.map((key) => [key.id, key]));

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
  const endpointOptions = endpointNameOptions(filterOptions?.endpoints, t);
  // Records outlive the endpoint or model they name, so both filters also take
  // a typed name.
  const modelOptions = (filterOptions?.models ?? []).map((name) => ({
    value: name,
  }));
  const truncatedNotice = t("ai_traces.filters.optionsTruncated");

  // Scope, window and filters of the current view — the list pages through
  // them and the export downloads them.
  const filterArgs: AITraceFilterParams = {
    workspace,
    endpoint_name: endpointName || undefined,
    endpoint_type: endpointType || undefined,
    status: status || undefined,
    stream_state: streamState || undefined,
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
        <TimeRangePicker
          className="h-8"
          value={timeWindow}
          onChange={setTimeWindow}
        />
        <SearchFilter
          allowTyped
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
        <EndpointTypeFilter value={endpointType} onChange={setEndpointType} />
        <StatusCodeFilter value={status} onChange={setStatus} />
        <Select
          value={streamState || "all"}
          onValueChange={(v) => setStreamState(v === "all" ? "" : v)}
        >
          <SelectTrigger
            className="w-[180px]"
            data-testid="stream-state-filter"
          >
            <SelectValue placeholder={t("ai_traces.filters.streamState")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              {t("ai_traces.filters.allStreamStates")}
            </SelectItem>
            {STREAM_STATE_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {describeStreamState(option, t)?.label ?? option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <SearchFilter
          allowTyped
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
        <ApiKeyFilter value={apiKeyId} onChange={setApiKeyId} apiKeys={keys} />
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
            <SelectItem value="error">error</SelectItem>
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
            {items.map((row) => {
              const tokenCell = describeTraceTokenCell(row, t);
              const throughput = formatTraceThroughput(row);
              return (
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
                      {endpointTypeLabel(row.endpoint_type, t)}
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
                  <TableCell className="whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <StatusBadge status={row.response_status} />
                      <StreamOutcomeBadge streamState={row.stream_state} />
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[140px] text-sm">
                    <ApiKeyLabel
                      name={keysById.get(row.api_key_id ?? "")?.metadata?.name}
                      displayName={
                        keysById.get(row.api_key_id ?? "")?.metadata
                          ?.display_name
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
                    <span className="inline-flex items-center justify-end gap-1.5">
                      {tokenCell.text ??
                        (tokenCell.showEmptyValue ? <EmptyValue /> : null)}
                      {tokenCell.badge ? (
                        <TraceUsageBadge badge={tokenCell.badge} />
                      ) : null}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs whitespace-nowrap">
                    {throughput ?? <EmptyValue />}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs whitespace-nowrap">
                    {formatDuration(row.duration_ms)}
                  </TableCell>
                  <TableCell className="text-xs font-mono">
                    {row.finish_reason || <EmptyValue />}
                  </TableCell>
                </TableRow>
              );
            })}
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

// formatDuration renders the request duration in seconds with 2 decimals.
function formatDuration(durationMs?: number): React.ReactNode {
  if (durationMs == null) {
    return <EmptyValue />;
  }
  return `${(durationMs / 1000).toFixed(2)} s`;
}
