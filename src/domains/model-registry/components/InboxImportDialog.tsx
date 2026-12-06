import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LoadingIcon } from "@/components/ui/loading";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { InboxImportPanel } from "@/domains/model-registry/components/InboxImportPanel";
import { InboxProblemList } from "@/domains/model-registry/components/InboxProblemList";
import { useRegistryInbox } from "@/domains/model-registry/hooks/use-registry-inbox";
import type { InboxEntry } from "@/domains/model-registry/lib/model-registries";
import {
  type InboxRowView,
  inboxFailure,
  inboxFailureKey,
  inboxFormatLabelKey,
  inboxPaths,
  inboxRowView,
} from "@/domains/model-registry/lib/model-registry-inbox";
import type { ModelRegistry } from "@/domains/model-registry/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { formatBytes } from "@/foundation/role/unit";

const COLUMN_COUNT = 6;

const Code = ({ children }: { children: string }) => (
  <code className="break-all rounded-sm bg-[var(--nt-fill-neutral-opaque-1)] px-1 font-mono text-xs">
    {children}
  </code>
);

/** A row spanning the whole table, for the loading, error and empty states. */
const FullWidthRow = ({
  className,
  testId,
  children,
}: {
  className?: string;
  testId?: string;
  children: ReactNode;
}) => (
  <TableRow>
    <TableCell
      colSpan={COLUMN_COUNT}
      className={className}
      data-testid={testId}
    >
      {children}
    </TableCell>
  </TableRow>
);

const PLACEHOLDER_CELL = "py-6 text-center text-sm text-muted-foreground";

const CheckResult = ({
  entry,
  view,
}: {
  entry: InboxEntry;
  view: InboxRowView;
}) => {
  const { t } = useTranslation();

  if (!view.checked) {
    return (
      <span
        className="flex items-center gap-1.5 text-xs text-muted-foreground"
        data-testid="inbox-check-timeout"
      >
        <Clock className="h-3.5 w-3.5 shrink-0" />
        {t("model_registries.inbox.status.timeout")}
      </span>
    );
  }

  const clean = view.canImport && !view.warnings.length && !view.tempFiles;

  return (
    <div className="space-y-1">
      {clean ? (
        <span className="flex items-center gap-1.5 text-xs text-[var(--nt-fill-positive-base)]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          {t("model_registries.inbox.status.ready")}
        </span>
      ) : null}
      {view.tempFiles ? (
        <p
          className="flex gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-500"
          data-testid="inbox-temp-files"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {t("model_registries.inbox.status.tempFiles")}
        </p>
      ) : null}
      {!entry.claimable ? (
        <p
          className="flex gap-1.5 text-xs text-destructive"
          data-testid="inbox-unclaimable"
        >
          <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {t("model_registries.inbox.status.unclaimable")}
        </p>
      ) : null}
      <InboxProblemList problems={view.errors} tone="error" />
      <InboxProblemList problems={view.warnings} tone="warning" />
    </div>
  );
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: string;
  registry: ModelRegistry;
};

/**
 * Lists the directories in a registry's inbox with what the shallow check
 * found, and imports one at a time. Problems block or warn per their
 * severity; a check that timed out or a directory the server cannot move is
 * shown as such rather than as a fault of the model.
 */
export const InboxImportDialog = ({
  open,
  onOpenChange,
  workspace,
  registry,
}: Props) => {
  const { t } = useTranslation();
  const name = registry.metadata.name;
  const inbox = useRegistryInbox(workspace, name, open);
  const [selected, setSelected] = useState<string | null>(null);
  const paths = inboxPaths(registry.spec.url);
  const entries = inbox.data ?? [];

  const changeOpen = (next: boolean) => {
    if (!next) setSelected(null);
    onOpenChange(next);
  };

  const body = () => {
    if (inbox.isFetching && !inbox.data) {
      return (
        <FullWidthRow className={PLACEHOLDER_CELL}>
          <LoadingIcon className="mr-2 inline h-4 w-4" />
          {t("model_registries.inbox.checking")}
        </FullWidthRow>
      );
    }

    if (inbox.error) {
      const failure = inboxFailure(inbox.error);

      return (
        <FullWidthRow>
          <Alert variant="destructive" data-testid="inbox-list-error">
            <AlertTitle>{t(inboxFailureKey(failure.kind))}</AlertTitle>
            <AlertDescription>
              <p className="break-words text-xs">{failure.detail}</p>
            </AlertDescription>
          </Alert>
        </FullWidthRow>
      );
    }

    if (entries.length === 0) {
      return (
        <FullWidthRow className={PLACEHOLDER_CELL} testId="inbox-empty">
          {t("model_registries.inbox.empty")}
        </FullWidthRow>
      );
    }

    return entries.map((entry) => {
      const view = inboxRowView(entry);
      const formatKey = inboxFormatLabelKey(entry.format);
      const isSelected = selected === entry.name;

      return (
        <Fragment key={entry.name}>
          <TableRow data-testid={`inbox-row-${entry.name}`}>
            <TableCell className="max-w-[200px] break-all font-medium">
              {entry.name}
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {formatKey ? t(formatKey) : entry.format}
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {formatBytes(entry.size_bytes)}
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {entry.file_count}
            </TableCell>
            <TableCell className="min-w-[240px]">
              <CheckResult entry={entry} view={view} />
            </TableCell>
            <TableCell className="text-right">
              <Button
                size="sm"
                variant={isSelected ? "secondary" : "outline"}
                disabled={!view.canImport}
                onClick={() => setSelected(isSelected ? null : entry.name)}
                data-testid={`inbox-import-${entry.name}`}
              >
                {t("model_registries.inbox.import")}
              </Button>
            </TableCell>
          </TableRow>
          {isSelected ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={COLUMN_COUNT} className="bg-muted/40">
                <InboxImportPanel
                  workspace={workspace}
                  registry={name}
                  entry={entry}
                  view={view}
                  onClose={() => setSelected(null)}
                />
              </TableCell>
            </TableRow>
          ) : null}
        </Fragment>
      );
    });
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        className="max-h-[90vh] max-w-5xl overflow-y-auto"
        data-testid="inbox-import-dialog"
      >
        <DialogHeader>
          <DialogTitle>{t("model_registries.inbox.title")}</DialogTitle>
          <DialogDescription>
            {t("model_registries.inbox.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {t("model_registries.inbox.inboxPath")}
            </span>
            <Code>{paths.inbox}</Code>
          </div>

          <Alert variant="info">
            <AlertDescription>
              <p className="text-xs leading-5" data-testid="inbox-copy-guide">
                {t("model_registries.inbox.copyGuide")}
              </p>
            </AlertDescription>
          </Alert>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {inbox.data
                ? t("model_registries.inbox.count", { count: entries.length })
                : null}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => inbox.refetch()}
              disabled={inbox.isFetching}
              data-testid="inbox-refresh"
            >
              {inbox.isFetching ? (
                <LoadingIcon className="mr-1.5 h-3.5 w-3.5" />
              ) : (
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t("model_registries.inbox.refresh")}
            </Button>
          </div>

          <div className="rounded-[var(--nt-radius-input)] border">
            <Table data-testid="inbox-table">
              <TableHeader>
                <TableRow>
                  <TableHead>
                    {t("model_registries.inbox.columns.directory")}
                  </TableHead>
                  <TableHead>
                    {t("model_registries.inbox.columns.format")}
                  </TableHead>
                  <TableHead>
                    {t("model_registries.inbox.columns.size")}
                  </TableHead>
                  <TableHead>
                    {t("model_registries.inbox.columns.files")}
                  </TableHead>
                  <TableHead>
                    {t("model_registries.inbox.columns.check")}
                  </TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>{body()}</TableBody>
            </Table>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
