import { type FocusEvent, type PointerEvent, useRef, useState } from "react";

const KEY_ATTRIBUTE = "data-preview-key";

/** Which of a bar's popovers is open: at most one, keyed by segment.
 *
 * The HoverCard primitive owns the delays, the pointer's way into the popover
 * and Escape. This only adds what it lacks: focus and hover each keep a popover
 * open when the other ends, and closing one falls back to the focused segment.
 */
export function useAllocationPreview(availableKeys: readonly string[]) {
  const groupRef = useRef<HTMLDivElement>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  // A segment that disappears must not reopen its popover when it returns.
  if (openKey != null && !availableKeys.includes(openKey)) setOpenKey(null);

  const focusedKey = () => {
    const active = document.activeElement;
    return active && groupRef.current?.contains(active)
      ? active.getAttribute(KEY_ATTRIBUTE)
      : null;
  };
  // The primitive skips its own close when the event is default-prevented.
  const keepOpenWhileFocused = (key: string) => (event: PointerEvent) => {
    if (focusedKey() === key) event.preventDefault();
  };

  return {
    groupRef,
    cardProps: (key: string) => ({
      open: openKey === key,
      openDelay: 120,
      closeDelay: 80,
      onOpenChange: (open: boolean) => {
        if (open) {
          setOpenKey(key);
          return;
        }
        const focused = focusedKey();
        const next = focused === key ? null : focused;
        // A late close must not close the segment that replaced this one.
        setOpenKey((current) => (current === key ? next : current));
      },
    }),
    triggerProps: (key: string) => ({
      [KEY_ATTRIBUTE]: key,
      onPointerLeave: keepOpenWhileFocused(key),
      onBlur: (event: FocusEvent) => {
        if (event.currentTarget.matches(":hover")) event.preventDefault();
      },
    }),
    contentProps: (key: string) => ({
      onPointerLeave: keepOpenWhileFocused(key),
    }),
  };
}
