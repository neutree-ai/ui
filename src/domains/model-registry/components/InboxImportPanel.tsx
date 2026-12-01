import { AlertTriangle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingIcon } from "@/components/ui/loading";
import { InboxProblemList } from "@/domains/model-registry/components/InboxProblemList";
import { ReferenceList } from "@/domains/model-registry/components/ModelDeleteDialog";
import { useImportFromRegistryInbox } from "@/domains/model-registry/hooks/use-registry-inbox";
import type { InboxEntry } from "@/domains/model-registry/lib/model-registries";
import {
  defaultImportName,
  type InboxFailure,
  importNameError,
  importRequest,
  importVersionError,
  inboxFailure,
  inboxFailureKey,
  inboxProblemLabelKey,
  inboxRowView,
} from "@/domains/model-registry/lib/model-registry-inbox";
import { useTranslation } from "@/foundation/lib/i18n";

type Props = {
  workspace: string;
  registry: string;
  entry: InboxEntry;
  onClose: () => void;
  onShowNfsGuide: () => void;
};

/** The import form under one inbox row: model name, optional version, and
 * whatever the server answers, including the overwrite offer on a conflict. */
export const InboxImportPanel = ({
  workspace,
  registry,
  entry,
  onClose,
  onShowNfsGuide,
}: Props) => {
  const { t } = useTranslation();
  const importDir = useImportFromRegistryInbox();
  const view = inboxRowView(entry);
  const [name, setName] = useState(() => defaultImportName(entry.name));
  const [version, setVersion] = useState("");
  const [showErrors, setShowErrors] = useState({ name: false, version: false });
  const [failure, setFailure] = useState<InboxFailure | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const nameError = importNameError(name);
  const versionError = importVersionError(version);
  const tag = `${name.toLowerCase()}:${
    version.toLowerCase() || t("model_registries.inbox.form.autoVersion")
  }`;

  const submit = (force: boolean) => {
    const body = importRequest(name, version, force);

    if (!body) {
      setShowErrors({ name: true, version: true });
      return;
    }

    setFailure(null);
    importDir.mutate(
      { workspace, registry, dir: entry.name, body },
      {
        onSuccess: (result) => {
          const warnings = result.warnings ?? [];
          toast.success(
            t("model_registries.inbox.success", {
              tag: `${result.name}:${result.version}`,
            }),
            warnings.length
              ? {
                  description: warnings
                    .map((w) => {
                      const key = inboxProblemLabelKey(w.code);
                      return key ? t(key) : w.message;
                    })
                    .join("; "),
                }
              : undefined,
          );
          onClose();
        },
        onError: (error) => setFailure(inboxFailure(error)),
      },
    );
  };

  const changeName = (value: string) => {
    setName(value);
    setShowErrors((s) => ({ ...s, name: true }));
    setFailure(null);
  };

  const changeVersion = (value: string) => {
    setVersion(value);
    setShowErrors((s) => ({ ...s, version: true }));
    setFailure(null);
  };

  return (
    <div className="space-y-3 py-1" data-testid="inbox-import-panel">
      {view.tempFiles ? (
        <Alert variant="warning" data-testid="inbox-panel-temp-files">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>
            {t("model_registries.inbox.status.tempFiles")}
          </AlertTitle>
          <AlertDescription className="text-xs">
            {t("model_registries.inbox.status.tempFilesHint")}
            {view.tempFiles.path ? (
              <span className="ml-1 font-mono">{view.tempFiles.path}</span>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      {view.warnings.length ? (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">
            {t("model_registries.inbox.form.warnings")}
          </p>
          <InboxProblemList problems={view.warnings} tone="warning" />
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="inbox-import-name">
            {t("model_registries.inbox.form.name")}
          </Label>
          <Input
            id="inbox-import-name"
            value={name}
            onChange={(e) => changeName(e.target.value)}
            aria-invalid={showErrors.name && !!nameError}
            data-testid="inbox-import-name"
          />
          {showErrors.name && nameError ? (
            <p className="text-xs text-destructive">{t(nameError)}</p>
          ) : null}
        </div>
        <div className="space-y-1">
          <Label htmlFor="inbox-import-version">
            {t("model_registries.inbox.form.version")}
          </Label>
          <Input
            id="inbox-import-version"
            value={version}
            placeholder={t("model_registries.inbox.form.versionPlaceholder")}
            onChange={(e) => changeVersion(e.target.value)}
            aria-invalid={showErrors.version && !!versionError}
            data-testid="inbox-import-version"
          />
          {showErrors.version && versionError ? (
            <p className="text-xs text-destructive">{t(versionError)}</p>
          ) : null}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        {t("model_registries.inbox.form.preview", { tag })}
        <span className="ml-1">
          {t("model_registries.inbox.form.deepCheck")}
        </span>
      </p>

      {failure ? (
        <Alert
          variant={
            failure.kind === "already_exists" ? "warning" : "destructive"
          }
          data-testid={`inbox-import-failure-${failure.kind}`}
        >
          <AlertTitle>{t(inboxFailureKey(failure.kind))}</AlertTitle>
          <AlertDescription>
            <div className="space-y-2 text-xs">
              {failure.problems.length ? (
                <InboxProblemList problems={failure.problems} tone="error" />
              ) : null}
              {failure.references.length ? (
                <ReferenceList references={failure.references} />
              ) : null}
              {failure.kind === "storage_permission_denied" ? (
                <button
                  type="button"
                  className="underline underline-offset-2"
                  onClick={onShowNfsGuide}
                >
                  {t("model_registries.inbox.status.seeNfs")}
                </button>
              ) : null}
              <p className="break-words opacity-80">{failure.detail}</p>
              {failure.kind === "already_exists" ? (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setConfirmOverwrite(true)}
                  data-testid="inbox-overwrite"
                >
                  {t("model_registries.inbox.overwrite")}
                </Button>
              ) : null}
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onClose}>
          {t("buttons.cancel")}
        </Button>
        <Button
          size="sm"
          onClick={() => submit(false)}
          disabled={importDir.isLoading}
          data-testid="inbox-import-submit"
        >
          {importDir.isLoading ? <LoadingIcon className="mr-2" /> : null}
          {t("model_registries.inbox.import")}
        </Button>
      </div>

      <AlertDialog open={confirmOverwrite} onOpenChange={setConfirmOverwrite}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("model_registries.inbox.overwriteConfirm.title", { tag })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("model_registries.inbox.overwriteConfirm.description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("buttons.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => submit(true)}
              data-testid="inbox-overwrite-confirm"
            >
              {t("model_registries.inbox.overwrite")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
