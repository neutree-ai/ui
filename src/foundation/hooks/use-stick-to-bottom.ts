import { useCallback, useEffect, useRef, useState } from "react";
import {
  canScroll,
  directionFromScrollKey,
  isScrolledToBottom,
  type ScrollDirection,
  touchAxis,
} from "@/foundation/lib/stick-to-bottom";

type ScrollToBottomBehavior = "auto" | "smooth";

const RETURN_TO_LATEST_GRACE_MS = 350;
const SCROLL_SETTLE_FALLBACK_MS = 180;

type TouchGesture = {
  startX: number;
  startY: number;
  axis: ReturnType<typeof touchAxis>;
};

/**
 * Written as statements rather than one `&&` chain: every line here is a
 * decision the hook makes, and each is expected to be exercised — in a
 * document without `matchMedia`, and in one that answers either way.
 */
function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;

  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

/**
 * A wheel or touch event bubbles through nested scrollers before it reaches
 * the transcript. If an inner element can still move in that direction, its
 * scrollbar owns the gesture and the transcript must not claim it.
 */
function innerElementCanConsumeScroll(
  target: EventTarget | null,
  boundary: HTMLElement,
  direction: ScrollDirection,
) {
  if (!(target instanceof Element)) return false;

  let current: Element | null = target;
  while (current && current !== boundary) {
    if (current instanceof HTMLElement && canScroll(current, direction)) {
      return true;
    }
    current = current.parentElement;
  }

  return false;
}

/**
 * Keeps a conversation at its latest content until the reader explicitly
 * moves away from it.
 *
 * The state is deliberately split into three different facts:
 *
 * - `followingRef` records what the reader asked for. Only a recognizable
 *   scroll input or `scrollToBottom()` may change it.
 * - Content and container changes move the destination. While the reader is
 *   following, those changes never turn following off.
 * - `scroll` reports where the browser put the view. It is evidence, not an
 *   instruction. Scroll anchoring and our own pins must not be mistaken for
 *   the reader leaving the latest content.
 *
 * Attach `scrollRef` to the element that actually scrolls — for a Radix scroll
 * area that is its viewport, not its root — and `contentRef` to the element
 * that grows. When the scrollbar is drawn outside the scrolling element, as
 * Radix does, attach `rootRef` to the element that holds both; otherwise leave
 * it unattached.
 */
export function useStickToBottom() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const followingRef = useRef(true);
  /** Until when reaching the end counts as the reader's own downward scroll. */
  const returnUntilRef = useRef(0);
  /** Set exactly while a smooth jump is travelling. */
  const settleTimerRef = useRef<number | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);

  const pinToEnd = useCallback(() => {
    const element = scrollRef.current;
    if (!element || !canScroll(element, "down")) return;
    element.scrollTop = element.scrollHeight;
  }, []);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current === null) return;
    window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = null;
  }, []);

  /**
   * Runs one leg of a smooth jump, and again whenever a leg ends: content that
   * arrived during the animation moved the end, so the jump is finished only
   * when there is nothing left to travel.
   *
   * A leg ends on `scrollend`, or, where the browser does not send one, when
   * the scroll events go quiet.
   */
  const travelToEnd = useCallback(
    function travelToEnd() {
      clearSettleTimer();
      const element = scrollRef.current;
      if (!element || !canScroll(element, "down")) return;

      settleTimerRef.current = window.setTimeout(
        travelToEnd,
        SCROLL_SETTLE_FALLBACK_MS,
      );
      element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
    },
    [clearSettleTimer],
  );

  const cancelTravel = useCallback(() => {
    if (settleTimerRef.current === null) return;
    clearSettleTimer();

    // Clearing our own state does not stop an animation the browser is
    // already running. Replacing its destination with the current position
    // cancels that animation without moving the reader.
    const element = scrollRef.current;
    element?.scrollTo({
      top: element.scrollTop,
      left: element.scrollLeft,
      behavior: "instant",
    });
  }, [clearSettleTimer]);

  const stopFollowing = useCallback(() => {
    followingRef.current = false;
    returnUntilRef.current = 0;
    cancelTravel();
    setIsAtBottom(false);
  }, [cancelTravel]);

  const scrollToBottom = useCallback(
    (behavior: ScrollToBottomBehavior = "auto") => {
      followingRef.current = true;
      returnUntilRef.current = 0;
      setIsAtBottom(true);

      if (behavior === "smooth" && !prefersReducedMotion()) {
        // A jump already under way retargets itself when its leg ends.
        if (settleTimerRef.current === null) travelToEnd();
        return;
      }

      cancelTravel();
      pinToEnd();
    },
    [cancelTravel, pinToEnd, travelToEnd],
  );

  useEffect(() => {
    const scrollElement = scrollRef.current;
    const contentElement = contentRef.current;
    if (!scrollElement || !contentElement) return;
    const inputRoot = rootRef.current ?? scrollElement;

    // A conversation opens at its latest turn.
    pinToEnd();

    let touchGesture: TouchGesture | null = null;
    let scrollbarDragY: number | null = null;

    const expectReturnToLatest = () => {
      returnUntilRef.current = performance.now() + RETURN_TO_LATEST_GRACE_MS;
    };

    /**
     * Applies a reader's scroll input, and says whether it was the
     * transcript's to act on.
     */
    const applyReaderScroll = (
      direction: ScrollDirection,
      target: EventTarget | null = null,
    ): boolean => {
      // Already what the reader is getting. Checked first because it is the
      // common case, and everything below measures layout.
      if (followingRef.current === (direction === "down")) return false;
      if (innerElementCanConsumeScroll(target, scrollElement, direction)) {
        return false;
      }

      if (direction === "down") expectReturnToLatest();
      else if (canScroll(scrollElement, "up")) stopFollowing();
      return true;
    };

    const handleScroll = () => {
      if (followingRef.current) {
        if (settleTimerRef.current !== null) {
          // Still travelling: the leg ends when these events go quiet.
          clearSettleTimer();
          settleTimerRef.current = window.setTimeout(
            travelToEnd,
            SCROLL_SETTLE_FALLBACK_MS,
          );
        }
        return;
      }

      const atBottom = isScrolledToBottom(scrollElement);
      setIsAtBottom(atBottom);
      if (performance.now() >= returnUntilRef.current) return;

      if (atBottom) {
        scrollToBottom();
      } else {
        // Touch and wheel momentum can continue after the last input event.
        // Keep a downward request alive while the view is still moving.
        expectReturnToLatest();
      }
    };

    const handleScrollEnd = () => {
      if (settleTimerRef.current !== null) travelToEnd();
    };

    const handleWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      const direction = event.deltaY < 0 ? "up" : "down";
      const applied = applyReaderScroll(direction, event.target);

      // At the very end the wheel moves nothing, so no scroll event will come
      // to resume on.
      if (
        applied &&
        direction === "down" &&
        !canScroll(scrollElement, "down")
      ) {
        scrollToBottom();
      }
    };

    const handleTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch || event.touches.length !== 1) return;
      touchGesture = {
        startX: touch.clientX,
        startY: touch.clientY,
        axis: null,
      };
    };

    const handleTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch || !touchGesture) return;

      const deltaY = touch.clientY - touchGesture.startY;
      touchGesture.axis ??= touchAxis(
        touch.clientX - touchGesture.startX,
        deltaY,
      );
      if (touchGesture.axis !== "vertical") return;

      // Dragging a finger down reveals earlier content.
      applyReaderScroll(deltaY > 0 ? "up" : "down", event.target);
    };

    const clearTouchGesture = () => {
      touchGesture = null;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      const direction = directionFromScrollKey(event);
      if (direction) applyReaderScroll(direction);
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      const isNativeScrollbar = target === scrollElement;
      const isSeparateScrollbar =
        target instanceof Node && !scrollElement.contains(target);
      if (event.button !== 0 || (!isNativeScrollbar && !isSeparateScrollbar)) {
        return;
      }
      scrollbarDragY = event.clientY;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (scrollbarDragY === null || event.buttons === 0) return;
      const deltaY = event.clientY - scrollbarDragY;
      if (deltaY === 0) return;

      // A scrollbar thumb moves in the same direction as the content.
      scrollbarDragY = event.clientY;
      applyReaderScroll(deltaY > 0 ? "down" : "up");
    };

    const clearScrollbarDrag = () => {
      scrollbarDragY = null;
    };

    const listeners = new AbortController();
    const { signal } = listeners;
    const passive = { passive: true, signal };
    scrollElement.addEventListener("scroll", handleScroll, passive);
    scrollElement.addEventListener("scrollend", handleScrollEnd, { signal });
    scrollElement.addEventListener("keydown", handleKeyDown, { signal });
    inputRoot.addEventListener("wheel", handleWheel, passive);
    inputRoot.addEventListener("touchstart", handleTouchStart, passive);
    inputRoot.addEventListener("touchmove", handleTouchMove, passive);
    inputRoot.addEventListener("touchend", clearTouchGesture, passive);
    inputRoot.addEventListener("touchcancel", clearTouchGesture, passive);
    inputRoot.addEventListener("pointerdown", handlePointerDown, { signal });
    window.addEventListener("pointermove", handlePointerMove, { signal });
    window.addEventListener("pointerup", clearScrollbarDrag, { signal });
    window.addEventListener("pointercancel", clearScrollbarDrag, { signal });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        if (followingRef.current) {
          // A smooth jump re-reads the live end when its leg finishes. Pinning
          // here would turn it into an abrupt one.
          if (settleTimerRef.current === null) pinToEnd();
        } else {
          // This only controls whether "Latest" is useful. It must not resume
          // following by itself.
          setIsAtBottom(isScrolledToBottom(scrollElement));
        }
      });
      observer.observe(contentElement);
      observer.observe(scrollElement);
    }

    return () => {
      observer?.disconnect();
      listeners.abort();
      clearSettleTimer();
    };
  }, [clearSettleTimer, pinToEnd, scrollToBottom, stopFollowing, travelToEnd]);

  return { rootRef, scrollRef, contentRef, isAtBottom, scrollToBottom };
}
