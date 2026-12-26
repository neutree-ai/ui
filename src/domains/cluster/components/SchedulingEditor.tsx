import { useState } from "react";
import { useTranslation } from "react-i18next";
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
import { useNodePolicyUpdate } from "@/domains/cluster/hooks/use-node-policy-update";
import {
  cordonRows,
  cordonSelection,
  lastSchedulingNode,
  nodeDeviceCordons,
  nodePolicyUpdate,
  nodeScheduling,
  selectionChanged,
} from "@/domains/cluster/lib/device-cordon";
import type { Cluster } from "@/domains/cluster/types";
import type { AcceleratorCapabilities } from "@/foundation/types/resource-types";

export type CordonTarget = {
  cluster: Cluster;
  name: string;
  uuid?: string;
  node?: boolean;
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
  const { cluster, name, uuid, node } = target;
  const { t } = useTranslation();
  const {
    update,
    saving: isLoading,
    error,
  } = useNodePolicyUpdate(cluster, onClose);
  const original = cordonSelection(cluster, name);
  const { choices } = nodeDeviceCordons(cluster, name, capabilities);
  const [disabledDevices, setDisabledDevices] = useState(
    () => new Set(original),
  );
  const changed = choices.some(
    (id) => disabledDevices.has(id) !== original.includes(id),
  );
  const restore = node
    ? nodeScheduling(cluster, name).requested
    : uuid && original.includes(uuid);
  const label = node
    ? restore
      ? t("clusters.cordon.resumeNode")
      : t("clusters.cordon.disableNode")
    : uuid
      ? restore
        ? t("clusters.cordon.resume")
        : t("clusters.cordon.block")
      : t("clusters.cordon.manage");
  async function save() {
    const next = new Set(disabledDevices);
    if (uuid) {
      if (restore) next.delete(uuid);
      else next.add(uuid);
    }
    await update(
      (latest) => {
        if (selectionChanged(cluster, latest, name)) return null;
        if (!node) {
          const allowed = new Set(
            nodeDeviceCordons(latest, name, capabilities).choices,
          );
          if ([...next].some((id) => !allowed.has(id))) return null;
        }
        return nodePolicyUpdate(
          latest,
          name,
          node ? { disable: !restore } : { cordon_devices: [...next] },
        );
      },
      node ? t("clusters.cordon.nodeSaved") : t("clusters.cordon.saved"),
      t("clusters.cordon.conflict"),
    );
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
            {label} · {name}
          </DialogTitle>
          <DialogDescription>
            {node
              ? restore
                ? t("clusters.cordon.restoreNodeImpact")
                : t("clusters.cordon.nodeImpact")
              : uuid
                ? restore
                  ? t("clusters.cordon.restoreImpact")
                  : t("clusters.cordon.impact")
                : t("clusters.cordon.manageImpact")}
          </DialogDescription>
        </DialogHeader>
        {node ? (
          !restore &&
          lastSchedulingNode(cluster, name) && (
            <p className="text-sm text-amber-700">
              {t("clusters.cordon.lastNode")}
            </p>
          )
        ) : uuid ? (
          <code className="break-all text-xs">{uuid}</code>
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
                {cordonRows(cluster, name).map(({ uuid: id, gpu, state }) => {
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
                          checked={editable && !disabledDevices.has(id)}
                          disabled={isLoading || !editable}
                          onCheckedChange={(allowed) => {
                            const next = new Set(disabledDevices);
                            if (allowed) next.delete(id);
                            else next.add(id);
                            setDisabledDevices(next);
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
                })}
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
          {!node && !uuid && choices.length > 1 && (
            <div className="flex items-center gap-4 sm:mr-auto">
              <Button
                variant="link"
                className="p-0"
                disabled={isLoading || disabledDevices.size === 0}
                onClick={() => setDisabledDevices(new Set())}
              >
                {t("clusters.cordon.allowAll")}
              </Button>
              <Button
                variant="link"
                className="p-0"
                disabled={isLoading || disabledDevices.size === choices.length}
                onClick={() => setDisabledDevices(new Set(choices))}
              >
                {t("clusters.cordon.disableAll")}
              </Button>
            </div>
          )}
          <Button variant="outline" disabled={isLoading} onClick={onClose}>
            {t("buttons.cancel")}
          </Button>
          <Button
            disabled={isLoading || (!node && !uuid && !changed)}
            onClick={save}
          >
            {node || uuid ? label : t("buttons.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
