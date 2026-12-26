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
  labelPrefix,
  managedNodeLabels,
  nodeLabelUpdate,
  sameLabels,
  validateNodeLabels,
} from "@/domains/cluster/lib/node-labels";
import type { Cluster } from "@/domains/cluster/types";
import { useTranslation } from "@/foundation/lib/i18n";

export function NodeLabelEditor({
  cluster,
  name,
  onClose,
}: {
  cluster: Cluster;
  name: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { update, saving, error } = useNodePolicyUpdate(cluster, onClose);
  const current = managedNodeLabels(cluster, name);
  const [rows, setRows] = useState(() =>
    Object.entries(current.labels).map(([key, value], id) => ({
      key,
      value,
      id,
    })),
  );
  const [attempted, setAttempted] = useState(false);
  const invalid = validateNodeLabels(rows, current);
  const unchanged = sameLabels(
    current.labels,
    Object.fromEntries(rows.map((row) => [row.key, row.value])),
  );
  const save = async () => {
    setAttempted(true);
    if (invalid || unchanged) return;
    await update(
      (latest) => nodeLabelUpdate(cluster, latest, name, rows),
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
            {t("clusters.nodeLabels.edit")} · {name}
          </DialogTitle>
          <DialogDescription>
            {t("clusters.nodeLabels.description")}
          </DialogDescription>
        </DialogHeader>
        <fieldset disabled={saving} className="min-w-0 space-y-3">
          <div className="max-h-[45vh] space-y-2 overflow-y-auto">
            {rows.map((row) => (
              <div className="flex gap-2" key={row.id}>
                <Input
                  aria-label={t("endpoints.placement.key")}
                  value={row.key}
                  placeholder={labelPrefix}
                  onChange={(event) =>
                    setRows(
                      rows.map((item) =>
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
                    setRows(
                      rows.map((item) =>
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
                  onClick={() => setRows(rows.filter((item) => item !== row))}
                >
                  {t("buttons.delete")}
                </Button>
              </div>
            ))}
          </div>
          {current.present && (
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setRows([
                  ...rows,
                  {
                    key: labelPrefix,
                    value: "",
                    id: (rows.at(-1)?.id ?? -1) + 1,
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
            disabled={saving || (!invalid && unchanged)}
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
  state: ReturnType<typeof managedNodeLabels>;
}) {
  const { t } = useTranslation();
  return state.pending ? (
    <p className="text-xs text-muted-foreground">
      {t("clusters.nodeLabels.pending")}
    </p>
  ) : null;
}
