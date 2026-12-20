import type { ReactNode } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

/**
 * A record's details in a sheet from the right: a title (with whatever sits
 * beside it, such as a status), an optional description, and a scrolling
 * body. The content renders only while open.
 */
export const DetailDrawer = ({
  open,
  onClose,
  title,
  description,
  testId,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  testId?: string;
  children: ReactNode;
}) => (
  <Sheet open={open} onOpenChange={(next) => next || onClose()}>
    <SheetContent
      side="right"
      className="flex w-[640px] flex-col sm:max-w-[640px]"
      data-testid={testId}
      {...(description ? {} : { "aria-describedby": undefined })}
    >
      {open && (
        <>
          <SheetHeader>
            <SheetTitle className="flex flex-wrap items-center gap-3">
              {title}
            </SheetTitle>
            {description && <SheetDescription>{description}</SheetDescription>}
          </SheetHeader>
          <ScrollArea className="-mx-6 flex-1 px-6">
            <div className="space-y-5 pb-6">{children}</div>
          </ScrollArea>
        </>
      )}
    </SheetContent>
  </Sheet>
);
