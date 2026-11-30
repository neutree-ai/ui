import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingIcon } from "@/components/ui/loading";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUpdateRegistryModelVersion } from "@/domains/model-registry/hooks/use-registry-model-version";
import { aliasConflictMessage } from "@/domains/model-registry/lib/model-registry-display-models";
import {
  MODEL_INFO_NUMBER_FIELDS,
  MODEL_INFO_TEXT_FIELDS,
  MOE_UNSET,
  modelEditInitialState,
  modelEditPatch,
  modelInfoPlaceholder,
} from "@/domains/model-registry/lib/model-registry-model-edit";
import { useTranslation } from "@/foundation/lib/i18n";
import type { RegistryModelRef } from "@/foundation/model-reference/registry-models";
import { RegistryModelError } from "@/foundation/model-reference/registry-models";
import type { ModelAliasConflict } from "@/foundation/types/model-types";
import type { ModelInfo } from "@/foundation/types/serving-types";

/**
 * Edits the two things about a model a user owns: its display alias and the
 * info fields they fill in by hand (`lib/model-registry-model-edit`).
 */

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  modelRef: RegistryModelRef;
  /** The physical model name, which this dialog never changes. */
  modelName: string;
  alias?: string;
  info?: ModelInfo | null;
};

export const ModelEditDialog = ({
  open,
  onOpenChange,
  modelRef,
  modelName,
  alias,
  info,
}: Props) => {
  const { t } = useTranslation();
  const update = useUpdateRegistryModelVersion();

  const [state, setState] = useState(() => modelEditInitialState(info, alias));
  const [conflict, setConflict] = useState<ModelAliasConflict | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  // Remounting on open is what keeps the form in step with a model that was
  // edited elsewhere since this dialog was last closed.
  const reset = (nextOpen: boolean) => {
    if (nextOpen) {
      setState(modelEditInitialState(info, alias));
      setConflict(null);
      setFailure(null);
    }

    onOpenChange(nextOpen);
  };

  const setField = (key: string, value: string) =>
    setState((current) => ({
      ...current,
      fields: { ...current.fields, [key]: value },
    }));

  const submit = () => {
    const body = modelEditPatch(state, info, alias);

    if (Object.keys(body).length === 0) {
      reset(false);

      return;
    }

    setConflict(null);
    setFailure(null);

    update.mutate(
      { ref: modelRef, body },
      {
        onSuccess: () => {
          toast.success(t("model_registries.models.edit.success"));
          reset(false);
        },
        onError: (error) => {
          // A taken alias is reported where the alias is typed, naming what it
          // collided with. A toast would take the answer away from the field
          // the user has to change.
          if (
            error instanceof RegistryModelError &&
            error.status === 409 &&
            error.body.conflict
          ) {
            setConflict(error.body.conflict);

            return;
          }

          setFailure(error.message);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("model_registries.models.edit.title")}</DialogTitle>
          <DialogDescription>
            {t("model_registries.models.edit.description", {
              name: modelName,
              version: modelRef.version ?? "",
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="model-alias">
              {t("model_registries.models.fields.alias")}
            </Label>
            <Input
              id="model-alias"
              data-testid="model-alias-input"
              value={state.alias}
              placeholder={t("model_registries.models.edit.aliasPlaceholder")}
              onChange={(event) => {
                setConflict(null);
                setState((current) => ({
                  ...current,
                  alias: event.target.value,
                }));
              }}
            />
            <p className="text-xs text-muted-foreground">
              {t("model_registries.models.edit.aliasHint")}
            </p>
            {conflict ? (
              <p
                className="text-sm text-destructive"
                data-testid="model-alias-conflict"
              >
                {aliasConflictMessage(conflict, t)}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label>{t("model_registries.models.edit.manualSection")}</Label>
            <p className="text-xs text-muted-foreground">
              {t("model_registries.models.edit.manualHint")}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {MODEL_INFO_TEXT_FIELDS.map((field) => (
                <div key={field.key} className="space-y-1">
                  <Label
                    htmlFor={`model-info-${field.key}`}
                    className="text-xs font-normal text-muted-foreground"
                  >
                    {t(`model_registries.models.fields.${field.labelKey}`)}
                  </Label>
                  <Input
                    id={`model-info-${field.key}`}
                    value={state.fields[field.key] ?? ""}
                    placeholder={modelInfoPlaceholder(info, field.key)}
                    onChange={(event) =>
                      setField(field.key, event.target.value)
                    }
                  />
                </div>
              ))}
              {MODEL_INFO_NUMBER_FIELDS.map((field) => (
                <div key={field.key} className="space-y-1">
                  <Label
                    htmlFor={`model-info-${field.key}`}
                    className="text-xs font-normal text-muted-foreground"
                  >
                    {t(`model_registries.models.fields.${field.labelKey}`)}
                  </Label>
                  <Input
                    id={`model-info-${field.key}`}
                    type="number"
                    value={state.fields[field.key] ?? ""}
                    placeholder={modelInfoPlaceholder(info, field.key)}
                    onChange={(event) =>
                      setField(field.key, event.target.value)
                    }
                  />
                </div>
              ))}
              <div className="space-y-1">
                <Label className="text-xs font-normal text-muted-foreground">
                  {t("model_registries.models.fields.isMoe")}
                </Label>
                <Select
                  value={state.isMoe}
                  onValueChange={(value) =>
                    setState((current) => ({ ...current, isMoe: value }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={MOE_UNSET}>
                      {t("model_registries.models.edit.unset")}
                    </SelectItem>
                    <SelectItem value="true">
                      {t("model_registries.models.values.yes")}
                    </SelectItem>
                    <SelectItem value="false">
                      {t("model_registries.models.values.no")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {failure ? (
            <p
              className="text-sm text-destructive"
              data-testid="model-edit-error"
            >
              {failure}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => reset(false)}>
            {t("buttons.cancel")}
          </Button>
          <Button
            onClick={submit}
            disabled={update.isLoading}
            data-testid="model-edit-submit"
          >
            {update.isLoading ? <LoadingIcon className="mr-2" /> : null}
            {t("buttons.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
