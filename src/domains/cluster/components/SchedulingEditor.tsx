import {
  useCustomMutation,
  useDataProvider,
  useInvalidate,
} from "@refinedev/core";
import { useState } from "react";
import { useTranslation } from "react-i18next";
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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  buildSchedulingPatch,
  cordonRows,
  getSchedulingAction,
  hasSchedulingConfigChanged,
  isLastSchedulableNode,
  nodeDeviceCordons,
  type SchedulingChange,
} from "@/domains/cluster/lib/device-cordon";
import type { Cluster } from "@/domains/cluster/types";
import { getErrorMessage } from "@/foundation/scene/error-message";
import type { AcceleratorCapabilities } from "@/foundation/types/system-types";

export type CordonTarget = {
  cluster: Cluster;
  nodeName: string;
  change: SchedulingChange;
};

export function SchedulingEditor({
  target,
  capabilities,
  onClose,
}: {
  target: CordonTarget;
  capabilities?: AcceleratorCapabilities;
  onClose: () => void;
}) {
  const { cluster, nodeName, change } = target;
  const { t } = useTranslation();
  const { mutateAsync } = useCustomMutation();
  const dataProvider = useDataProvider();
  const [isLoading, setLoading] = useState(false);
  const invalidate = useInvalidate();
  const [error, setError] = useState("");
  const originalDeviceIDs =
    change.kind === "devices" ? change.cordonedDeviceIDs : [];
  const { editableDeviceIDs } = nodeDeviceCordons(
    cluster,
    nodeName,
    capabilities,
  );
  const [cordonedDeviceIDs, setCordonedDeviceIDs] = useState(
    () => new Set(originalDeviceIDs),
  );
  const changed = editableDeviceIDs.some(
    (id) => cordonedDeviceIDs.has(id) !== originalDeviceIDs.includes(id),
  );
  const { label, impact, success } = getSchedulingAction(change);

  async function save() {
    if (isLoading) return;
    setLoading(true);
    setError("");
    const update =
      change.kind === "devices"
        ? { ...change, cordonedDeviceIDs: [...cordonedDeviceIDs] }
        : change;
    try {
      const { data: latest } = await dataProvider().getOne<Cluster>({
        resource: "clusters",
        id: cluster.id,
      });
      if (
        !latest ||
        hasSchedulingConfigChanged(cluster, latest, nodeName, update)
      )
        throw new Error(t("clusters.cordon.conflict"));
      if (update.kind !== "node") {
        const { editableDeviceIDs } = nodeDeviceCordons(
          latest,
          nodeName,
          capabilities,
        );
        const devices =
          update.kind === "device"
            ? [update.deviceID]
            : update.cordonedDeviceIDs;
        if (devices.some((id) => !editableDeviceIDs.includes(id)))
          throw new Error(t("clusters.cordon.conflict"));
      }
      const result = await mutateAsync({
        ...buildSchedulingPatch(latest, nodeName, update),
        method: "patch",
        meta: { headers: { Prefer: "return=representation" } },
        successNotification: false,
        errorNotification: false,
      });
      if (!Array.isArray(result.data) || result.data.length !== 1)
        throw new Error(t("clusters.cordon.conflict"));
      toast.success(t(success));
      onClose();
    } catch (cause) {
      setError(getErrorMessage(cause, t("clusters.cordon.conflict")));
    } finally {
      setLoading(false);
      await invalidate({
        resource: "clusters",
        id: cluster.metadata.name,
        invalidates: ["list", "detail"],
      });
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isLoading) onClose();
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {t(label)} · {nodeName}
          </DialogTitle>
          <DialogDescription>{t(impact)}</DialogDescription>
        </DialogHeader>
        {change.kind === "node" ? (
          change.action === "disable" &&
          isLastSchedulableNode(cluster, nodeName) && (
            <p className="text-sm text-amber-700">
              {t("clusters.cordon.lastNode")}
            </p>
          )
        ) : change.kind === "device" ? (
          <code className="break-all text-xs">{change.deviceID}</code>
        ) : (
          <div className="max-h-[50vh] overflow-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">
                    {t("clusters.cordon.gpuName")}
                  </TableHead>
                  <TableHead className="w-36 whitespace-nowrap text-center">
                    {t("clusters.cordon.allow")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cordonRows(cluster, nodeName).map(
                  ({ uuid: id, gpu, state }) => {
                    const editable = editableDeviceIDs.includes(id);
                    const gpuName = gpu
                      ? `${t("clusters.fields.gpuNumber")} ${gpu.index} · ${gpu.product}`
                      : t("clusters.cordon.missing");
                    return (
                      <TableRow key={id}>
                        <TableCell className="py-3 pl-4">
                          <div className="font-medium">{gpuName}</div>
                          <div className="mt-0.5 break-all font-mono text-xs text-muted-foreground">
                            {id}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <Switch
                            aria-label={`${t("clusters.cordon.allow")} · ${gpuName} · ${id}`}
                            checked={
                              editable
                                ? !cordonedDeviceIDs.has(id)
                                : state === "allowed"
                            }
                            disabled={isLoading || !editable}
                            onCheckedChange={(allowed) => {
                              const next = new Set(cordonedDeviceIDs);
                              if (allowed) next.delete(id);
                              else next.add(id);
                              setCordonedDeviceIDs(next);
                            }}
                          />
                          {!editable && (
                            <div className="text-xs text-muted-foreground">
                              {t(`clusters.cordon.${state}`)}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  },
                )}
              </TableBody>
            </Table>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          {change.kind === "devices" && editableDeviceIDs.length > 1 && (
            <div className="flex items-center gap-4 sm:mr-auto">
              <Button
                variant="link"
                className="p-0"
                disabled={isLoading || cordonedDeviceIDs.size === 0}
                onClick={() => setCordonedDeviceIDs(new Set())}
              >
                {t("clusters.cordon.allowAll")}
              </Button>
              <Button
                variant="link"
                className="p-0"
                disabled={
                  isLoading ||
                  cordonedDeviceIDs.size === editableDeviceIDs.length
                }
                onClick={() => setCordonedDeviceIDs(new Set(editableDeviceIDs))}
              >
                {t("clusters.cordon.disableAll")}
              </Button>
            </div>
          )}
          <Button variant="outline" disabled={isLoading} onClick={onClose}>
            {t("buttons.cancel")}
          </Button>
          <Button
            disabled={isLoading || (change.kind === "devices" && !changed)}
            onClick={save}
          >
            {change.kind === "devices" ? t("buttons.save") : t(label)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
