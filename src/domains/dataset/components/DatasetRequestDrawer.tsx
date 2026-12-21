import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Loader } from "@/foundation/components/Loader";
import { useCopyToClipboard } from "@/foundation/hooks/use-copy-to-clipboard";
import { useTranslation } from "@/foundation/lib/i18n";
import { DetailFields } from "@/foundation/scene/DetailFields";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { getErrorMessage } from "@/foundation/scene/error-message";
import { useDatasetRequest } from "../hooks/use-dataset-requests";
import { requestFields } from "../lib/detail-fields";
import { requestNumber } from "../lib/requests";
import type { Dataset, DatasetRequest } from "../types";

/** One request: its figures from the table row, its complete text on demand. */
export function DatasetRequestDrawer({
  dataset,
  request,
  onClose,
}: {
  dataset: Dataset;
  request: DatasetRequest | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { request: detail, error } = useDatasetRequest(dataset, request);

  return (
    <Sheet open={request !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="flex w-full flex-col sm:w-[720px] sm:max-w-[720px]"
      >
        <SheetHeader>
          <SheetTitle>
            {request &&
              t("datasets.requests.detailTitle", {
                number: requestNumber(request),
              })}
          </SheetTitle>
          <SheetDescription>
            {t("datasets.requests.detailDescription")}
          </SheetDescription>
        </SheetHeader>
        {request && (
          <>
            <DetailFields
              fields={requestFields(request)}
              record={request}
              className="grid-cols-2"
            />
            {detail ? (
              <RequestText text={detail.text} />
            ) : error ? (
              <EmptyState>
                {getErrorMessage(error, t("datasets.requests.unavailable"))}
              </EmptyState>
            ) : (
              <Loader className="mx-auto w-8 text-muted-foreground" />
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

const RequestText = ({ text }: { text: string }) => {
  const { t } = useTranslation();
  const { copy, copied } = useCopyToClipboard();
  const CopyIcon = copied ? Check : Copy;
  return (
    <>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{t("datasets.requests.text")}</h3>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            copy(text, {
              successMessage: t("datasets.requests.copied"),
              errorMessage: t("datasets.requests.copyFailed"),
            })
          }
        >
          <CopyIcon className="h-4 w-4" />
          {t("buttons.copy")}
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-4 text-sm leading-6 [overflow-wrap:anywhere]">
        {text}
      </div>
    </>
  );
};
