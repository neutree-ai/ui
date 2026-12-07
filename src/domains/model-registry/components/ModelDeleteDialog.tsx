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
import { LoadingIcon } from "@/components/ui/loading";
import { ModelReferenceList } from "@/domains/model-registry/components/ModelReferenceList";
import { useDeleteRegistryModelVersion } from "@/domains/model-registry/hooks/use-registry-model-version";
import { useTranslation } from "@/foundation/lib/i18n";
import type { RegistryModelRef } from "@/foundation/model-reference/registry-models";
import {
  MODEL_REFERENCED_CODE,
  RegistryModelError,
} from "@/foundation/model-reference/registry-models";
import type { ModelReference } from "@/foundation/types/model-types";

/**
 * Deletes a model version, and when the server refuses because something still
 * points at it, lists what.
 *
 * The list is the whole point: a count tells a user they are blocked, the names
 * tell them what to go and change. An endpoint's phase is shown alongside it,
 * because "this is mid-deployment" is a different problem from "this is serving
 * traffic" and the server distinguishes the two.
 */

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  modelRef: RegistryModelRef;
  modelName: string;
  onDeleted?: () => void;
};

export const ModelDeleteDialog = ({
  open,
  onOpenChange,
  modelRef,
  modelName,
  onDeleted,
}: Props) => {
  const { t } = useTranslation();
  const remove = useDeleteRegistryModelVersion();
  const [references, setReferences] = useState<ModelReference[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const reset = (nextOpen: boolean) => {
    if (nextOpen) {
      setReferences(null);
      setFailure(null);
    }

    onOpenChange(nextOpen);
  };

  const submit = () => {
    setReferences(null);
    setFailure(null);

    remove.mutate(modelRef, {
      onSuccess: () => {
        toast.success(t("model_registries.models.delete.success"));
        reset(false);
        onDeleted?.();
      },
      onError: (error) => {
        if (
          error instanceof RegistryModelError &&
          error.body.code === MODEL_REFERENCED_CODE &&
          error.body.references?.length
        ) {
          setReferences(error.body.references);

          return;
        }

        setFailure(error.message);
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("model_registries.models.delete.title")}</DialogTitle>
          <DialogDescription>
            {t("model_registries.models.delete.description", {
              name: modelName,
              version: modelRef.version ?? "",
            })}
          </DialogDescription>
        </DialogHeader>

        {references ? (
          <div data-testid="model-delete-blocked">
            <p className="text-sm text-destructive">
              {t("model_registries.models.delete.blocked")}
            </p>
            <ModelReferenceList references={references} />
          </div>
        ) : null}

        {failure ? (
          <p
            className="text-sm text-destructive"
            data-testid="model-delete-error"
          >
            {failure}
          </p>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => reset(false)}>
            {t("buttons.cancel")}
          </Button>
          <Button
            variant="destructive"
            onClick={submit}
            disabled={remove.isLoading}
            data-testid="model-delete-submit"
          >
            {remove.isLoading ? <LoadingIcon className="mr-2" /> : null}
            {t("buttons.delete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
