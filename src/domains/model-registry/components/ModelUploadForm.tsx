import { TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { DirectoryPicker } from "@/domains/model-registry/components/DirectoryPicker";
import { RegistryProblemList } from "@/domains/model-registry/components/RegistryProblemList";
import { UploadFailureAlert } from "@/domains/model-registry/components/UploadFailureAlert";
import {
  useCreateUpload,
  useUploadBusy,
} from "@/domains/model-registry/hooks/use-model-upload";
import {
  importNameError,
  importRequest,
  importTag,
  importVersionError,
} from "@/domains/model-registry/lib/model-registry-inbox";
import {
  manifestOf,
  type PickedDirectory,
  pickedDirectoryError,
  uploadFailure,
  uploadFailureView,
} from "@/domains/model-registry/lib/model-upload";
import {
  type UnfinishedUpload,
  unfinishedConflict,
} from "@/domains/model-registry/lib/model-upload-store";
import type { ModelUploadTask } from "@/domains/model-registry/lib/model-upload-task";
import type { UploadTarget } from "@/domains/model-registry/lib/model-uploads";
import { pathStructureWarnings } from "@/domains/model-registry/lib/registry-problems";
import { useTranslation } from "@/foundation/lib/i18n";
import { formatBytes } from "@/foundation/role/unit";

const Field = ({
  id,
  label,
  value,
  placeholder,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  error: string | null;
  onChange: (value: string) => void;
}) => (
  <div className="space-y-1">
    <Label htmlFor={id}>{label}</Label>
    <Input
      id={id}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={!!error}
      data-testid={id}
    />
    {error ? <p className="text-xs text-destructive">{error}</p> : null}
  </div>
);

/** Picks a directory, names the model and creates the upload session. Name
 * and version follow the same rules as an inbox import. A version that is
 * already uploading on the registry, or has an unfinished session in this
 * browser, is refused: a new session would replace the remembered one. */
export const ModelUploadForm = ({
  target,
  unfinished,
  onStarted,
}: {
  target: UploadTarget;
  /** The unfinished sessions as the server confirmed them, once read. */
  unfinished?: UnfinishedUpload[];
  onStarted?: (task: ModelUploadTask) => void;
}) => {
  const { t } = useTranslation();
  const create = useCreateUpload();
  const [dir, setDir] = useState<PickedDirectory | null>(null);
  const [name, setName] = useState("");
  const [version, setVersion] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const dirError = dir ? pickedDirectoryError(dir) : null;
  const warnings = useMemo(
    () => (dir ? pathStructureWarnings(dir.files.map((f) => f.path)) : []),
    [dir],
  );
  const nameError = importNameError(name);
  const versionError = importVersionError(version);
  const tag = importTag(
    name,
    version,
    t("model_registries.upload.form.autoVersion"),
  );
  const busy = useUploadBusy(target, name, version);
  const conflict = unfinishedConflict(target, name, version, unfinished);
  const blocked = busy || !!conflict;
  const failure = create.error ? uploadFailure(create.error) : null;

  const pick = (picked: PickedDirectory) => {
    setDir(picked);
    if (!name || name === dir?.root.toLowerCase()) {
      setName(picked.root.toLowerCase());
    }
    if (create.error) create.reset();
  };

  const submit = (force: boolean) => {
    const body = importRequest(name, version, force);

    setShowErrors(true);
    if (!dir || dirError || !body || blocked) return;

    create.mutate(
      {
        target,
        body: { ...body, files: manifestOf(dir) },
        files: dir.files.map((f) => f.file),
        root: dir.root,
      },
      { onSuccess: (task) => onStarted?.(task) },
    );
  };

  const change = (set: (v: string) => void) => (value: string) => {
    set(value);
    setShowErrors(true);
    if (create.error) create.reset();
  };

  return (
    <div className="space-y-3" data-testid="model-upload-form">
      <div className="flex flex-wrap items-center gap-3">
        <DirectoryPicker onPick={pick} testId="model-upload-choose">
          {dir
            ? t("model_registries.upload.chooseAgain")
            : t("model_registries.upload.chooseDirectory")}
        </DirectoryPicker>
        <span
          className="text-sm text-muted-foreground"
          data-testid="model-upload-picked"
        >
          {dir
            ? t("model_registries.upload.picked", {
                root: dir.root,
                count: dir.files.length,
                size: formatBytes(dir.totalBytes),
              })
            : t("model_registries.upload.noDirectory")}
        </span>
      </div>
      {dir?.skipped.length ? (
        <p className="text-xs text-muted-foreground">
          {t("model_registries.upload.skipped", { count: dir.skipped.length })}
        </p>
      ) : null}
      {dirError ? (
        <p className="text-xs text-destructive">{t(dirError)}</p>
      ) : null}
      {warnings.length ? (
        <div className="space-y-1" data-testid="model-upload-warnings">
          <p className="text-xs text-muted-foreground">
            {t("model_registries.problems.warnings")}
          </p>
          <RegistryProblemList problems={warnings} tone="warning" />
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          id="model-upload-name"
          label={t("model_registries.upload.form.name")}
          value={name}
          error={showErrors && nameError ? t(nameError) : null}
          onChange={change(setName)}
        />
        <Field
          id="model-upload-version"
          label={t("model_registries.upload.form.version")}
          value={version}
          placeholder={t("model_registries.upload.form.versionPlaceholder")}
          error={showErrors && versionError ? t(versionError) : null}
          onChange={change(setVersion)}
        />
      </div>

      <p className="text-xs text-muted-foreground">
        {t("model_registries.upload.form.preview", { tag })}
      </p>
      {busy ? (
        <p className="text-xs text-destructive" data-testid="model-upload-busy">
          {t("model_registries.upload.busy", { tag })}
        </p>
      ) : null}
      {conflict ? (
        <Alert variant="warning" data-testid="model-upload-unfinished-conflict">
          <TriangleAlert className="h-4 w-4" />
          <AlertDescription>
            {t("model_registries.upload.unfinished.conflict", { tag })}
          </AlertDescription>
        </Alert>
      ) : null}

      {failure ? (
        <UploadFailureAlert
          failure={failure}
          tone={uploadFailureView(failure.kind, "create").tone}
        >
          {uploadFailureView(failure.kind, "create").offersOverwrite ? (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => setConfirmOverwrite(true)}
              data-testid="model-upload-overwrite"
            >
              {t("model_registries.upload.overwrite")}
            </Button>
          ) : null}
        </UploadFailureAlert>
      ) : null}

      <div className="flex justify-end">
        <Button
          onClick={() => submit(false)}
          disabled={!dir || !!dirError || blocked || create.isLoading}
          data-testid="model-upload-submit"
        >
          {create.isLoading ? <LoadingIcon className="mr-2" /> : null}
          {t("model_registries.upload.submit")}
        </Button>
      </div>

      <AlertDialog open={confirmOverwrite} onOpenChange={setConfirmOverwrite}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("model_registries.upload.overwriteConfirm.title", { tag })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("model_registries.upload.overwriteConfirm.description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("buttons.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => submit(true)}
              data-testid="model-upload-overwrite-confirm"
            >
              {t("model_registries.upload.overwrite")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
