import { useInvalidate, useUpdate } from "@refinedev/core";
import { Ban } from "lucide-react";
import { createContext, type ReactNode, useContext, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/foundation/scene/ConfirmDialog";
import { getErrorMessage } from "@/foundation/scene/error-message";
import { RowAction } from "@/foundation/scene/Table";
import type { Metadata } from "@/foundation/types/basic-types";

/** A record that a controller works on until `spec.cancel` stops it. */
type Cancellable = {
  metadata: Metadata;
  spec: { cancel?: boolean | null };
};

type CancelTexts = {
  title: string;
  description: (record: Cancellable) => string;
  confirm: string;
  keep: string;
  success: string;
  failed: string;
  /** Said when the PATCH matched no row. */
  noRow: string;
};

const CancelContext = createContext<((record: Cancellable) => void) | null>(
  null,
);

/** Asks before it cancels; null outside a `ResourceCancelProvider`. */
export const useRequestCancel = () => useContext(CancelContext);

/**
 * Holds the cancel confirmation outside any dropdown: a dialog mounted in a
 * menu item is unmounted by the click that closes the menu. Wrap the list and
 * show pages of a cancellable kind with this.
 */
export function ResourceCancelProvider({
  resource,
  texts,
  children,
}: {
  resource: string;
  texts: CancelTexts;
  children: ReactNode;
}) {
  const invalidate = useInvalidate();
  const { mutateAsync } = useUpdate();
  const [target, setTarget] = useState<Cancellable | null>(null);
  const [open, setOpen] = useState(false);

  const cancel = async (record: Cancellable) => {
    const { name, workspace } = record.metadata;
    try {
      const { data } = await mutateAsync({
        resource,
        id: name,
        // PostgREST replaces a composite column whole, so all of it goes back.
        values: { spec: { ...record.spec, cancel: true } },
        mutationMode: "pessimistic",
        meta: { idColumnName: "metadata->name", workspaced: true, workspace },
        successNotification: false,
        errorNotification: false,
      });
      // A PATCH the server matches to no row answers with an empty list.
      if (!data) throw new Error(texts.noRow);
      toast.success(texts.success);
    } catch (error) {
      toast.error(getErrorMessage(error, texts.failed));
    }
    await invalidate({
      resource,
      id: name,
      invalidates: ["list", "detail"],
    });
  };

  return (
    <CancelContext.Provider
      value={(record) => {
        setTarget(record);
        setOpen(true);
      }}
    >
      {children}
      {target && (
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title={texts.title}
          description={texts.description(target)}
          okText={texts.confirm}
          okButtonVariant="destructive"
          cancelText={texts.keep}
          onConfirm={() => cancel(target)}
        />
      )}
    </CancelContext.Provider>
  );
}

/** Row or header menu item that asks before it cancels. */
export function ResourceCancelAction({
  record,
  title,
  disabled,
}: {
  record: Cancellable;
  title: string;
  disabled?: boolean;
}) {
  const requestCancel = useRequestCancel();
  return (
    <RowAction
      icon={<Ban size={16} />}
      title={title}
      disabled={disabled}
      onClick={() => requestCancel?.(record)}
    />
  );
}
