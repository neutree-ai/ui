import { useInvalidate, useUpdate } from "@refinedev/core";
import { PauseCircle, PlayCircle } from "lucide-react";
import { createContext, type ReactNode, useContext, useState } from "react";
import { toast } from "sonner";
import { endpointCacheErrorMessage } from "@/domains/endpoint/lib/endpoint-cache-errors";
import {
  computeTogglePayload,
  derivePauseState,
} from "@/domains/endpoint/lib/pause-action";
import type { Endpoint } from "@/domains/endpoint/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { ConfirmDialog } from "@/foundation/scene/ConfirmDialog";
import { getErrorMessage } from "@/foundation/scene/error-message";
import { RowAction, type RowActionProps } from "@/foundation/scene/Table";

type PauseTarget = { endpoint: Endpoint; resource: string };

/** What differs between pausing a running endpoint and resuming a paused one. */
const MODES = {
  pause: {
    Icon: PauseCircle,
    action: "endpoints.actions.pause",
    title: "endpoints.pauseConfirm.pauseTitle",
    success: "endpoints.messages.pauseSuccess",
    failed: "endpoints.messages.pauseFailed",
  },
  resume: {
    Icon: PlayCircle,
    action: "endpoints.actions.resume",
    title: "endpoints.pauseConfirm.resumeTitle",
    success: "endpoints.messages.resumeSuccess",
    failed: "endpoints.messages.resumeFailed",
  },
} as const;

type EndpointPauseContextValue = {
  openPauseConfirm: (target: PauseTarget) => void;
};

const EndpointPauseContext = createContext<EndpointPauseContextValue | null>(
  null,
);

/**
 * Holds the pause/resume confirmation outside any dropdown. The action lives
 * inside the row/page menu, and a dialog mounted there is unmounted by the
 * same click that closes the menu. Wrap the list and show pages with this.
 */
export function EndpointPauseProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<PauseTarget | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <EndpointPauseContext.Provider
      value={{
        openPauseConfirm: (next) => {
          setTarget(next);
          setOpen(true);
        },
      }}
    >
      {children}
      {target && (
        <EndpointPauseConfirmDialog
          target={target}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </EndpointPauseContext.Provider>
  );
}

type EndpointPauseActionProps = RowActionProps & {
  endpoint: Endpoint;
  resource?: string;
};

/** Menu item that asks for confirmation through the provider before pausing
 * or resuming. Safe inside dropdown content — no dialog lives here. */
export const EndpointPauseAction = ({
  endpoint,
  resource = "endpoints",
  title,
  disabled,
  icon,
  ...props
}: EndpointPauseActionProps) => {
  const { t } = useTranslation();
  const context = useContext(EndpointPauseContext);
  const mode = MODES[derivePauseState(endpoint).isPaused ? "resume" : "pause"];

  return (
    <RowAction
      {...props}
      icon={icon ?? <mode.Icon size={16} />}
      title={title ?? t(mode.action)}
      disabled={disabled || !context}
      onClick={() => context?.openPauseConfirm({ endpoint, resource })}
    />
  );
};

EndpointPauseAction.displayName = "EndpointPauseAction";

function EndpointPauseConfirmDialog({
  target: { endpoint, resource },
  open,
  onOpenChange,
}: {
  target: PauseTarget;
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const { t } = useTranslation();
  const invalidate = useInvalidate();
  const { mutateAsync } = useUpdate<Endpoint>();
  const { isPaused, resumeReplicaCount } = derivePauseState(endpoint);
  const mode = MODES[isPaused ? "resume" : "pause"];
  const name = endpoint.metadata.name;

  const handleConfirm = async () => {
    const { nextReplicaCount, nextLabels } = computeTogglePayload(endpoint);

    try {
      await mutateAsync({
        resource,
        id: name,
        values: {
          ...endpoint,
          metadata: {
            ...endpoint.metadata,
            labels: nextLabels,
          },
          spec: {
            ...endpoint.spec,
            replicas: {
              ...(endpoint.spec.replicas ?? { num: nextReplicaCount }),
              num: nextReplicaCount,
            },
          },
        },
        mutationMode: "pessimistic",
        meta: {
          idColumnName: "metadata->name",
          workspace: endpoint.metadata.workspace,
          workspaced: true,
        },
        successNotification: false,
        errorNotification: false,
      });

      toast.success(t(mode.success));

      await invalidate({
        resource,
        id: name,
        invalidates: ["list", "detail"],
      });
    } catch (error) {
      toast.error(
        endpointCacheErrorMessage(t, error) ??
          getErrorMessage(error, t(mode.failed)),
      );
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t(mode.title)}
      description={
        isPaused
          ? t("endpoints.pauseConfirm.resumeDescription", {
              name,
              count: resumeReplicaCount,
            })
          : t("endpoints.pauseConfirm.pauseDescription", { name })
      }
      okText={t(mode.action)}
      okIcon={<mode.Icon className="mr-2 h-4 w-4" />}
      cancelText={t("buttons.cancel")}
      onConfirm={handleConfirm}
    />
  );
}
