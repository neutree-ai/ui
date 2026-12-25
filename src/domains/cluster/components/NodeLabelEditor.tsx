import {
  useCustomMutation,
  useDataProvider,
  useInvalidate,
} from "@refinedev/core";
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
import {
  labelPrefix,
  managedNodeLabels,
  nodeLabelUpdate,
  sameLabels,
  validateNodeLabels,
} from "@/domains/cluster/lib/node-labels";
import type { Cluster } from "@/domains/cluster/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { getErrorMessage } from "@/foundation/scene/error-message";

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
  const provider = useDataProvider();
  const invalidate = useInvalidate();
  const { mutateAsync } = useCustomMutation();
  const current = managedNodeLabels(cluster, name);
  const [rows, setRows] = useState(() =>
    Object.entries(current.labels).map(([key, value], id) => ({
      key,
      value,
      id,
    })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [attempted, setAttempted] = useState(false);
  const invalid = validateNodeLabels(rows, current);
  const unchanged = sameLabels(
    current.labels,
    Object.fromEntries(rows.map((row) => [row.key, row.value])),
  );
  const save = async () => {
    setAttempted(true);
    if (invalid || unchanged || saving) return;
    setSaving(true);
    setError("");
    try {
      const { data: latest } = await provider().getOne<Cluster>({
        resource: "clusters",
        id: cluster.id,
      });
      const update = latest && nodeLabelUpdate(cluster, latest, name, rows);
      if (!update) throw new Error(t("clusters.nodeLabels.conflict"));
      const result = await mutateAsync({
        ...update,
        method: "patch",
        meta: { headers: { Prefer: "return=representation" } },
        successNotification: false,
        errorNotification: false,
      });
      if (!Array.isArray(result.data) || result.data.length !== 1)
        throw new Error(t("clusters.nodeLabels.conflict"));
      toast.success(t("clusters.nodeLabels.saved"));
      onClose();
    } catch (cause) {
      setError(getErrorMessage(cause, t("clusters.nodeLabels.conflict")));
    } finally {
      setSaving(false);
      await invalidate({
        resource: "clusters",
        id: cluster.metadata.name,
        invalidates: ["list", "detail"],
      });
    }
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
          {current.uid && !current.replaced && (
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
  if (state.error || state.replaced) {
    return (
      <p className="max-w-sm whitespace-normal break-words text-xs text-destructive">
        {state.replaced ? t("clusters.nodeLabels.replaced") : state.error}
      </p>
    );
  }
  return state.pending ? (
    <p className="text-xs text-muted-foreground">
      {t("clusters.nodeLabels.pending")}
    </p>
  ) : null;
}
