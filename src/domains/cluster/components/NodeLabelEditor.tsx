import { useState } from "react";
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
import { useNodePolicyUpdate } from "@/domains/cluster/hooks/use-node-policy-update";
import {
  buildNodeLabelUpdate,
  getNodeLabelState,
  sameLabels,
  validateNodeLabels,
} from "@/domains/cluster/lib/node-labels";
import type { Cluster } from "@/domains/cluster/types";
import { useTranslation } from "@/foundation/lib/i18n";

export function NodeLabelEditor({
  cluster,
  nodeName,
  onClose,
}: {
  cluster: Cluster;
  nodeName: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { updateNodePolicy, saving, error } = useNodePolicyUpdate(
    cluster,
    onClose,
  );
  const labelState = getNodeLabelState(cluster, nodeName);
  const [draftLabels, setDraftLabels] = useState(() =>
    Object.entries(labelState.desiredLabels).map(([key, value], id) => ({
      key,
      value,
      id,
    })),
  );
  const [attempted, setAttempted] = useState(false);
  const invalid = validateNodeLabels(draftLabels);
  const unchanged = sameLabels(
    labelState.desiredLabels,
    Object.fromEntries(draftLabels.map((label) => [label.key, label.value])),
  );
  const save = async () => {
    setAttempted(true);
    if (invalid || unchanged) return;
    await updateNodePolicy(
      (latestCluster) =>
        buildNodeLabelUpdate(cluster, latestCluster, nodeName, draftLabels),
      t("clusters.nodeLabels.saved"),
      t("clusters.nodeLabels.conflict"),
    );
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="break-all">
            {t("clusters.nodeLabels.edit")} · {nodeName}
          </DialogTitle>
          <DialogDescription>
            {t("clusters.nodeLabels.description")}
          </DialogDescription>
        </DialogHeader>
        <fieldset
          disabled={saving || !labelState.editable}
          className="min-w-0 space-y-3"
        >
          <div className="max-h-[45vh] space-y-2 overflow-y-auto">
            {draftLabels.map((row) => (
              <div className="flex gap-2" key={row.id}>
                <Input
                  aria-label={t("endpoints.placement.key")}
                  value={row.key}
                  placeholder={t("endpoints.placement.key")}
                  onChange={(event) =>
                    setDraftLabels(
                      draftLabels.map((item) =>
                        item === row
                          ? { ...item, key: event.target.value }
                          : item,
                      ),
                    )
                  }
                />
                <Input
                  aria-label={t("endpoints.placement.value")}
                  value={row.value}
                  placeholder={t("endpoints.placement.value")}
                  onChange={(event) =>
                    setDraftLabels(
                      draftLabels.map((item) =>
                        item === row
                          ? { ...item, value: event.target.value }
                          : item,
                      ),
                    )
                  }
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setDraftLabels(draftLabels.filter((item) => item !== row))
                  }
                >
                  {t("buttons.delete")}
                </Button>
              </div>
            ))}
          </div>
          {labelState.present && (
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setDraftLabels([
                  ...draftLabels,
                  {
                    key: "",
                    value: "",
                    id: (draftLabels.at(-1)?.id ?? -1) + 1,
                  },
                ])
              }
            >
              {t("endpoints.placement.add")}
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            {t("clusters.nodeLabels.hint")}
          </p>
          {(error || (invalid && attempted)) && (
            <p role="alert" className="text-sm text-destructive">
              {invalid ? t(invalid) : error}
            </p>
          )}
        </fieldset>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={onClose}
          >
            {t("buttons.cancel")}
          </Button>
          <Button
            type="button"
            disabled={saving || !labelState.editable || (!invalid && unchanged)}
            onClick={save}
          >
            {t("buttons.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function NodeLabelStatus({
  state,
}: {
  state: ReturnType<typeof getNodeLabelState>;
}) {
  const { t } = useTranslation();
  return state.pending ? (
    <p className="text-xs text-muted-foreground">
      {t("clusters.nodeLabels.pending")}
    </p>
  ) : null;
}
