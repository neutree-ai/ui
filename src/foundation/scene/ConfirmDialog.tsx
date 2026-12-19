import type { AlertDialogProps } from "@radix-ui/react-alert-dialog";
import type { VariantProps } from "class-variance-authority";
import { CheckIcon, XIcon } from "lucide-react";
import {
  type FC,
  isValidElement,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { buttonVariants } from "@/components/ui/button";
import { LoadingIcon } from "@/components/ui/loading";

type ConfirmDialogProps = AlertDialogProps & {
  title?: string;
  description?: string;
  okIcon?: ReactElement<SVGSVGElement>;
  okIconSide?: "left" | "right";
  cancelIconSide?: "left" | "right";
  cancelIcon?: ReactElement<SVGSVGElement>;
  okText?: string;
  cancelText?: string;
  loading?: boolean;
  okDisabled?: boolean;
  /**
   * When it returns a promise, the dialog stays open with the confirm button
   * loading and ignores close requests until the promise settles, then closes.
   * The caller reports failures; a rejection only closes the dialog.
   */
  onConfirm: () => void | Promise<unknown>;
  /** `data-testid` of the confirm button. */
  okTestId?: string;
  children?: ReactElement<SVGSVGElement>;
  content?: ReactNode;
  okButtonVariant?: VariantProps<typeof buttonVariants>["variant"];
  cancelButtonVariant?: VariantProps<typeof buttonVariants>["variant"];
  okButtonSize?: VariantProps<typeof buttonVariants>["size"];
  cancelButtonSize?: VariantProps<typeof buttonVariants>["size"];
};

export const ConfirmDialog: FC<ConfirmDialogProps> = ({
  children,
  title = "Are you sure?",
  description = "This action cannot be undone.",
  okText = "Ok",
  cancelText = "Cancel",
  okButtonSize = "default",
  cancelButtonSize = "default",
  okButtonVariant = "default",
  cancelButtonVariant = "outline",
  loading = false,
  okDisabled = false,
  okTestId,
  okIconSide = "left",
  cancelIconSide = "left",
  onConfirm,
  okIcon,
  cancelIcon,
  open,
  onOpenChange,
  defaultOpen,
  content,
}) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(
    defaultOpen ?? false,
  );
  const isOpen = open ?? uncontrolledOpen;
  const [confirming, setConfirming] = useState(false);
  // The action button closes the dialog in the same click that starts the
  // call; a ref sees the pending state before React re-renders.
  const confirmingRef = useRef(false);
  const busy = loading || confirming;

  const setOpen = (next: boolean) => {
    if (!next && confirmingRef.current) return;
    if (open === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  const handleConfirm = (event: MouseEvent<HTMLButtonElement>) => {
    const result = onConfirm();
    if (!(result instanceof Promise)) return;
    event.preventDefault();
    confirmingRef.current = true;
    setConfirming(true);
    void result
      .catch(() => {})
      .finally(() => {
        confirmingRef.current = false;
        setConfirming(false);
        setOpen(false);
      });
  };

  const CancelIcon = useMemo(() => {
    if (isValidElement(cancelIcon)) {
      return cancelIcon;
    }

    return <XIcon className="mr-2 h-4 w-4" />;
  }, [cancelIcon]);

  const OkIcon = useMemo(() => {
    if (busy) {
      return <LoadingIcon className="mr-2" />;
    }
    if (isValidElement(okIcon)) {
      return okIcon;
    }

    return <CheckIcon className="mr-2 h-4 w-4" />;
  }, [okIcon, busy]);

  return (
    <AlertDialog open={isOpen} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {content && (
          <div className="py-2 max-h-60 overflow-auto">{content}</div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel
            variant={cancelButtonVariant}
            size={cancelButtonSize}
            disabled={busy}
          >
            {cancelIconSide === "left" && CancelIcon}
            {cancelText}
            {cancelIconSide === "right" && CancelIcon}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={okButtonVariant}
            size={okButtonSize}
            disabled={busy || okDisabled}
            onClick={handleConfirm}
            data-testid={okTestId}
          >
            {okIconSide === "left" && OkIcon}
            {okText}
            {okIconSide === "right" && OkIcon}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

ConfirmDialog.displayName = "ConfirmDialog";
