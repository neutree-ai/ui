import { useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader } from "@/foundation/components/Loader";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { getErrorMessage } from "@/foundation/scene/error-message";
import { InfoHint } from "@/foundation/scene/InfoHint";
import { PaginationControls } from "@/foundation/scene/PaginationControls";
import { Section } from "@/foundation/scene/Section";
import { FieldValue } from "@/foundation/type/FieldValue";
import { useDatasetRequests } from "../hooks/use-dataset-requests";
import { formatOffset, hasSendTime, requestNumber } from "../lib/requests";
import type { Dataset, DatasetRequest } from "../types";
import { DatasetRequestDrawer } from "./DatasetRequestDrawer";
import { TokenCount } from "./TokenCount";

const DEFAULT_PAGE_SIZE = 20;

/** A ready dataset's requests, a page at a time; a row opens its full text. */
export function DatasetRequests({ dataset }: { dataset: Dataset }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [selected, setSelected] = useState<DatasetRequest | null>(null);
  const requests = useDatasetRequests(dataset, page, pageSize);

  if (requests.isLoading)
    return <Loader className="mx-auto my-12 block w-8 text-muted-foreground" />;
  if (!requests.page)
    return (
      <EmptyState>
        {requests.isForbidden
          ? t("datasets.requests.forbidden")
          : getErrorMessage(requests.error, t("datasets.requests.unavailable"))}
      </EmptyState>
    );

  const { items, total } = requests.page;
  const timed = hasSendTime(items);

  return (
    <Section
      title={t("datasets.sections.requests")}
      description={t("datasets.requests.description")}
    >
      <div className="space-y-4">
        <div className="rounded-md border border-border">
          <Table className="min-w-[960px] table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[90px]">
                  {t("datasets.requests.number")}
                </TableHead>
                {timed && (
                  <TableHead className="w-[150px]">
                    <HintedLabel
                      label={t("datasets.requests.sendTime")}
                      hint={t("datasets.hints.sendTime")}
                    />
                  </TableHead>
                )}
                <TableHead className="w-[130px]">
                  {t("datasets.lengths.input")}
                </TableHead>
                <TableHead className="w-[130px]">
                  {t("datasets.lengths.output")}
                </TableHead>
                <TableHead className="w-[160px]">
                  <HintedLabel
                    label={t("datasets.requests.sharedPrefix")}
                    hint={t("datasets.hints.requestSharedPrefix")}
                  />
                </TableHead>
                <TableHead>{t("datasets.requests.text")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow
                  key={item.index}
                  className="cursor-pointer"
                  onClick={() => setSelected(item)}
                >
                  <TableCell className="tabular-nums">
                    <FieldValue value={requestNumber(item)} />
                  </TableCell>
                  {timed && (
                    <TableCell className="whitespace-nowrap tabular-nums">
                      <FieldValue value={formatOffset(item.timestamp_ms)} />
                    </TableCell>
                  )}
                  <TableCell className="whitespace-nowrap tabular-nums">
                    <TokenCount value={item.input_tokens} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    <TokenCount value={item.output_tokens} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    <TokenCount value={item.shared_prefix_tokens} />
                  </TableCell>
                  <TableCell>
                    {/* The row's click target for the keyboard. */}
                    <button
                      type="button"
                      className="block w-full truncate rounded text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label={t("datasets.requests.open", {
                        number: requestNumber(item),
                      })}
                    >
                      {/* ddu-override: the preview is shown as the server cut it */}
                      {item.text_preview}
                    </button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <PaginationControls
          page={page}
          pageCount={Math.max(1, Math.ceil(total / pageSize))}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          summary={t("table.pagination.totalItems", { total })}
        />
      </div>
      <DatasetRequestDrawer
        dataset={dataset}
        request={selected}
        onClose={() => setSelected(null)}
      />
    </Section>
  );
}

const HintedLabel = ({ label, hint }: { label: string; hint: string }) => (
  <span className="inline-flex items-center gap-1">
    {label}
    <InfoHint label={hint} />
  </span>
);
