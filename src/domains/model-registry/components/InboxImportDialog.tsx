import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { RegistryFailureAlert } from "@/domains/model-registry/components/RegistryFailureAlert";
import { RegistryProblemList } from "@/domains/model-registry/components/RegistryProblemList";
import { useRegistryInbox } from "@/domains/model-registry/hooks/use-registry-inbox";
import type { InboxEntry } from "@/domains/model-registry/lib/model-registries";
import {
  type InboxRowView,
  inboxFailure,
  inboxFailureAlert,
  inboxFormatLabel,
  inboxPath,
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

const CheckResult = ({ view }: { view: InboxRowView }) => {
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

  return (
    <div className="space-y-1">
      {view.clean ? (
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
      {view.unclaimable ? (
        <div
          className="flex gap-1.5 text-xs text-destructive"
          data-testid="inbox-unclaimable"
        >
          <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            <p>{t("model_registries.inbox.status.unclaimable")}</p>
            <p className="text-muted-foreground">
              {t("model_registries.inbox.status.checkNfs")}
            </p>
          </div>
        </div>
      ) : null}
      <RegistryProblemList problems={view.errors} tone="error" />
      <RegistryProblemList problems={view.warnings} tone="warning" />
    </div>
  );
};

/** One inbox directory, and its import panel below it while selected. */
const InboxRow = ({
  workspace,
  registry,
  entry,
  selected,
  onSelect,
}: {
  workspace: string;
  registry: string;
  entry: InboxEntry;
  selected: boolean;
  onSelect: (selected: boolean) => void;
}) => {
  const { t } = useTranslation();
  const view = inboxRowView(entry);

  return (
    <>
      <TableRow data-testid={`inbox-row-${entry.name}`}>
        <TableCell className="max-w-[200px] break-all font-medium">
          {entry.name}
        </TableCell>
        <TableCell className="whitespace-nowrap">
          {inboxFormatLabel(entry.format, t)}
        </TableCell>
        <TableCell className="whitespace-nowrap">
          {formatBytes(entry.size_bytes)}
        </TableCell>
        <TableCell className="whitespace-nowrap">{entry.file_count}</TableCell>
        <TableCell className="min-w-[240px]">
          <CheckResult view={view} />
        </TableCell>
        <TableCell className="text-right">
          <Button
            size="sm"
            variant={selected ? "secondary" : "outline"}
            disabled={!view.canImport}
            onClick={() => onSelect(!selected)}
            data-testid={`inbox-import-${entry.name}`}
          >
            {t("model_registries.inbox.import")}
          </Button>
        </TableCell>
      </TableRow>
      {selected ? (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={COLUMN_COUNT} className="bg-muted/40">
            <InboxImportPanel
              workspace={workspace}
              registry={registry}
              entry={entry}
              view={view}
              onClose={() => onSelect(false)}
            />
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: string;
  registry: ModelRegistry;
};

/** Lists a registry's inbox with the shallow check's findings, and imports one
 * directory at a time. */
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
      return (
        <FullWidthRow>
          <RegistryFailureAlert
            {...inboxFailureAlert(inboxFailure(inbox.error), t)}
            testId="inbox-list-error"
          />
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

    return entries.map((entry) => (
      <InboxRow
        key={entry.name}
        workspace={workspace}
        registry={name}
        entry={entry}
        selected={selected === entry.name}
        onSelect={(next) => setSelected(next ? entry.name : null)}
      />
    ));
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
            <Code>{inboxPath(registry.spec.url)}</Code>
          </div>

          <Alert variant="info">
            <AlertDescription
              className="text-xs leading-5"
              data-testid="inbox-copy-guide"
            >
              {t("model_registries.inbox.copyGuide")}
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
