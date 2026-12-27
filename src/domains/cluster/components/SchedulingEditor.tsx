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
  cordonRows,
  cordonSelection,
  cordonUpdate,
  lastSchedulingNode,
  nodeDeviceCordons,
  nodeScheduling,
  selectionChanged,
} from "@/domains/cluster/lib/device-cordon";
import type { Cluster } from "@/domains/cluster/types";
import { getErrorMessage } from "@/foundation/scene/error-message";
import type { AcceleratorCapabilities } from "@/foundation/types/system-types";

export type CordonTarget = {
  cluster: Cluster;
  nodeName: string;
  deviceID?: string;
  isNode?: boolean;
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
  const { cluster, nodeName, deviceID, isNode } = target;
  const { t } = useTranslation();
  const { mutateAsync } = useCustomMutation();
  const dataProvider = useDataProvider();
  const [isLoading, setLoading] = useState(false);
  const invalidate = useInvalidate();
  const [error, setError] = useState("");
  const originalDeviceIDs = cordonSelection(cluster, nodeName);
  const { choices } = nodeDeviceCordons(cluster, nodeName, capabilities);
  const [cordonedDeviceIDs, setCordonedDeviceIDs] = useState(
    () => new Set(originalDeviceIDs),
  );
  const changed = choices.some(
    (id) => cordonedDeviceIDs.has(id) !== originalDeviceIDs.includes(id),
  );
  const restore = isNode
    ? nodeScheduling(cluster, nodeName).desiredUnschedulable
    : deviceID && originalDeviceIDs.includes(deviceID);
  const label = isNode
    ? restore
      ? t("clusters.cordon.resumeNode")
      : t("clusters.cordon.disableNode")
    : deviceID
      ? restore
        ? t("clusters.cordon.resume")
        : t("clusters.cordon.block")
      : t("clusters.cordon.manage");
  async function save() {
    if (isLoading) return;
    setLoading(true);
    setError("");
    const next = new Set(cordonedDeviceIDs);
    if (deviceID) {
      if (restore) next.delete(deviceID);
      else next.add(deviceID);
    }
    try {
      const { data: latest } = await dataProvider().getOne<Cluster>({
        resource: "clusters",
        id: cluster.id,
      });
      if (!latest || selectionChanged(cluster, latest, nodeName))
        throw new Error(t("clusters.cordon.conflict"));
      if (!isNode) {
        const allowed = new Set(
          nodeDeviceCordons(latest, nodeName, capabilities).choices,
        );
        if ([...next].some((id) => !allowed.has(id)))
          throw new Error(t("clusters.cordon.conflict"));
      }
      const result = await mutateAsync({
        ...cordonUpdate(latest, nodeName, isNode ? !restore : [...next]),
        method: "patch",
        meta: { headers: { Prefer: "return=representation" } },
        successNotification: false,
        errorNotification: false,
      });
      if (!Array.isArray(result.data) || result.data.length !== 1)
        throw new Error(t("clusters.cordon.conflict"));
      toast.success(
        isNode ? t("clusters.cordon.nodeSaved") : t("clusters.cordon.saved"),
      );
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
            {label} · {nodeName}
          </DialogTitle>
          <DialogDescription>
            {isNode
              ? restore
                ? t("clusters.cordon.restoreNodeImpact")
                : t("clusters.cordon.nodeImpact")
              : deviceID
                ? restore
                  ? t("clusters.cordon.restoreImpact")
                  : t("clusters.cordon.impact")
                : t("clusters.cordon.manageImpact")}
          </DialogDescription>
        </DialogHeader>
        {isNode ? (
          !restore &&
          lastSchedulingNode(cluster, nodeName) && (
            <p className="text-sm text-amber-700">
              {t("clusters.cordon.lastNode")}
            </p>
          )
        ) : deviceID ? (
          <code className="break-all text-xs">{deviceID}</code>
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
                    const editable = choices.includes(id);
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
          {!isNode && !deviceID && choices.length > 1 && (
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
                  isLoading || cordonedDeviceIDs.size === choices.length
                }
                onClick={() => setCordonedDeviceIDs(new Set(choices))}
              >
                {t("clusters.cordon.disableAll")}
              </Button>
            </div>
          )}
          <Button variant="outline" disabled={isLoading} onClick={onClose}>
            {t("buttons.cancel")}
          </Button>
          <Button
            disabled={isLoading || (!isNode && !deviceID && !changed)}
            onClick={save}
          >
            {isNode || deviceID ? label : t("buttons.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
