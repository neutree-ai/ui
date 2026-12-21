import { useCallback, useEffect, useRef, useState } from "react";
import { isScrolledToBottom } from "@/foundation/lib/stick-to-bottom";

type ScrollToBottomBehavior = "auto" | "smooth";
type ScrollDirection = "up" | "down";

const RETURN_TO_LATEST_GRACE_MS = 350;
const SCROLL_SETTLE_FALLBACK_MS = 180;
const TOUCH_AXIS_LOCK_PX = 6;

type ScrollOperation = {
  id: number;
  timer: number | null;
};

type TouchGesture = {
  startX: number;
  startY: number;
  axis: "horizontal" | "vertical" | null;
};

type PointerGesture = {
  startY: number;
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

function exactDistanceFromEnd(element: HTMLElement) {
  return element.scrollHeight - element.clientHeight - element.scrollTop;
}

function canScroll(element: HTMLElement, direction: ScrollDirection) {
  if (direction === "up") return element.scrollTop > 1;
  return exactDistanceFromEnd(element) > 1;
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

function directionFromScrollKey(event: KeyboardEvent): ScrollDirection | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;

  if (event.key === " " && event.shiftKey) return "up";
  if (
    event.key === " " ||
    event.key === "PageDown" ||
    event.key === "ArrowDown"
  ) {
    return "down";
  }
  if (
    event.key === "PageUp" ||
    event.key === "ArrowUp" ||
    event.key === "Home"
  ) {
    return "up";
  }
  if (event.key === "End") return "down";

  return null;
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
 * A smooth jump has an operation id. If the reader takes over, that id is
 * retired along with the browser animation, so a late completion callback
 * cannot change the new choice.
 */
export function useStickToBottom() {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const followingRef = useRef(true);
  const returnToLatestRef = useRef(false);
  const returnToLatestTimerRef = useRef<number | null>(null);
  const scrollOperationRef = useRef<ScrollOperation | null>(null);
  const scrollOperationIdRef = useRef(0);
  const [isAtBottom, setIsAtBottom] = useState(true);

  const clearReturnToLatest = useCallback(() => {
    returnToLatestRef.current = false;
    if (returnToLatestTimerRef.current !== null) {
      window.clearTimeout(returnToLatestTimerRef.current);
      returnToLatestTimerRef.current = null;
    }
  }, []);

  const armReturnToLatest = useCallback((extendCurrent = false) => {
    if (extendCurrent && !returnToLatestRef.current) return;

    returnToLatestRef.current = true;
    if (returnToLatestTimerRef.current !== null) {
      window.clearTimeout(returnToLatestTimerRef.current);
    }
    returnToLatestTimerRef.current = window.setTimeout(() => {
      returnToLatestRef.current = false;
      returnToLatestTimerRef.current = null;
    }, RETURN_TO_LATEST_GRACE_MS);
  }, []);

  const pinToEnd = useCallback(() => {
    const element = scrollRef.current;
    if (!element || exactDistanceFromEnd(element) <= 1) return;
    element.scrollTop = element.scrollHeight;
  }, []);

  const retireScrollOperation = useCallback((cancelInBrowser: boolean) => {
    const operation = scrollOperationRef.current;
    const element = scrollRef.current;

    if (operation && operation.timer !== null) {
      window.clearTimeout(operation.timer);
    }
    scrollOperationRef.current = null;
    scrollOperationIdRef.current += 1;

    if (cancelInBrowser && operation && element) {
      // Clearing our own state does not stop an animation the browser is
      // already running. Replacing its destination with the current position
      // cancels that animation without moving the reader.
      element.scrollTo({
        top: element.scrollTop,
        left: element.scrollLeft,
        behavior: "instant",
      });
    }
  }, []);

  const stopFollowing = useCallback(() => {
    if (!followingRef.current) return;

    followingRef.current = false;
    clearReturnToLatest();
    retireScrollOperation(true);
    setIsAtBottom(false);
  }, [clearReturnToLatest, retireScrollOperation]);

  const resumeFollowing = useCallback(() => {
    clearReturnToLatest();

    if (!followingRef.current) {
      followingRef.current = true;
      setIsAtBottom(true);
    }
    pinToEnd();
  }, [clearReturnToLatest, pinToEnd]);

  const startSmoothScrollToEnd = useCallback(function startSmoothScrollToEnd() {
    const element = scrollRef.current;
    if (!element || exactDistanceFromEnd(element) <= 1) return;

    const id = scrollOperationIdRef.current + 1;
    scrollOperationIdRef.current = id;
    scrollOperationRef.current = { id, timer: null };

    const settle = (settledId: number) => {
      const operation = scrollOperationRef.current;
      if (!operation || operation.id !== settledId) return;

      if (operation.timer !== null) {
        window.clearTimeout(operation.timer);
      }
      scrollOperationRef.current = null;

      if (!followingRef.current) return;

      const current = scrollRef.current;
      if (!current) return;
      if (exactDistanceFromEnd(current) > 1) {
        // The content moved while the animation was travelling. Finishing
        // this leg does not finish the reader's request: keep going until
        // the live end is actually reached.
        startSmoothScrollToEnd();
        return;
      }

      setIsAtBottom(true);
    };

    element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
    scrollOperationRef.current.timer = window.setTimeout(
      () => settle(id),
      SCROLL_SETTLE_FALLBACK_MS,
    );
  }, []);

  const scrollToBottom = useCallback(
    (behavior: ScrollToBottomBehavior = "auto") => {
      if (!followingRef.current) {
        followingRef.current = true;
        setIsAtBottom(true);
      }
      clearReturnToLatest();

      if (behavior === "smooth" && !prefersReducedMotion()) {
        if (!scrollOperationRef.current) {
          retireScrollOperation(true);
          startSmoothScrollToEnd();
        }
        return;
      }

      retireScrollOperation(true);
      pinToEnd();
    },
    [
      clearReturnToLatest,
      pinToEnd,
      retireScrollOperation,
      startSmoothScrollToEnd,
    ],
  );

  const handleScroll = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;

    if (followingRef.current) {
      const operation = scrollOperationRef.current;
      if (operation) {
        if (operation.timer !== null) {
          window.clearTimeout(operation.timer);
        }
        operation.timer = window.setTimeout(() => {
          const currentOperation = scrollOperationRef.current;
          if (!currentOperation || currentOperation.id !== operation.id) return;
          if (!followingRef.current) return;
          if (exactDistanceFromEnd(element) <= 1) {
            if (currentOperation.timer !== null) {
              window.clearTimeout(currentOperation.timer);
            }
            scrollOperationRef.current = null;
            setIsAtBottom(true);
            return;
          }

          // No `scrollend` arrived (or this browser does not provide one).
          // A quiet scroll stream is the fallback end for this leg. Retarget
          // immediately if content advanced during it.
          currentOperation.timer = null;
          scrollOperationRef.current = null;
          startSmoothScrollToEnd();
        }, SCROLL_SETTLE_FALLBACK_MS);
      }
      return;
    }

    const atBottom = isScrolledToBottom(element);
    setIsAtBottom(atBottom);

    if (atBottom && returnToLatestRef.current) {
      resumeFollowing();
    } else if (returnToLatestRef.current) {
      // Touch and wheel momentum can continue after the last input event. Keep
      // a downward request alive while the view is still moving toward the end.
      armReturnToLatest(true);
    }
  }, [armReturnToLatest, resumeFollowing, startSmoothScrollToEnd]);

  useEffect(() => {
    const scrollElement = scrollRef.current;
    const contentElement = contentRef.current;
    if (!scrollElement || !contentElement) return;
    const inputRoot = scrollElement.hasAttribute(
      "data-radix-scroll-area-viewport",
    )
      ? (scrollElement.parentElement ?? scrollElement)
      : scrollElement;

    // A conversation opens at its latest turn.
    pinToEnd();

    let touchGesture: TouchGesture | null = null;
    let pointerGesture: PointerGesture | null = null;

    const handleWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;

      const direction: ScrollDirection = event.deltaY < 0 ? "up" : "down";
      if (
        innerElementCanConsumeScroll(event.target, scrollElement, direction)
      ) {
        return;
      }

      if (direction === "up") {
        if (canScroll(scrollElement, "up")) stopFollowing();
        return;
      }

      if (exactDistanceFromEnd(scrollElement) <= 1) {
        resumeFollowing();
      } else {
        armReturnToLatest();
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

      const deltaX = touch.clientX - touchGesture.startX;
      const deltaY = touch.clientY - touchGesture.startY;
      if (touchGesture.axis === null) {
        if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < TOUCH_AXIS_LOCK_PX) {
          return;
        }
        touchGesture.axis =
          Math.abs(deltaX) > Math.abs(deltaY) ? "horizontal" : "vertical";
      }
      if (touchGesture.axis !== "vertical") return;

      // Dragging a finger down reveals earlier content.
      const direction: ScrollDirection = deltaY > 0 ? "up" : "down";
      if (
        innerElementCanConsumeScroll(event.target, scrollElement, direction)
      ) {
        return;
      }

      if (direction === "up") {
        if (canScroll(scrollElement, "up")) stopFollowing();
      } else {
        armReturnToLatest();
      }
    };

    const clearTouchGesture = () => {
      touchGesture = null;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      const direction = directionFromScrollKey(event);
      if (!direction) return;

      if (direction === "up") {
        if (canScroll(scrollElement, "up")) stopFollowing();
      } else {
        armReturnToLatest();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      const isNativeScrollbar = target === scrollElement;
      const isRadixScrollbar =
        inputRoot !== scrollElement &&
        target instanceof Node &&
        inputRoot.contains(target) &&
        !scrollElement.contains(target);
      if (event.button !== 0 || (!isNativeScrollbar && !isRadixScrollbar)) {
        return;
      }
      pointerGesture = { startY: event.clientY };
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!pointerGesture || event.buttons === 0) return;
      const deltaY = event.clientY - pointerGesture.startY;
      if (deltaY === 0) return;

      // A scrollbar thumb moves in the same direction as the content.
      const direction: ScrollDirection = deltaY > 0 ? "down" : "up";
      pointerGesture.startY = event.clientY;

      if (direction === "up") {
        if (canScroll(scrollElement, "up")) stopFollowing();
      } else {
        armReturnToLatest();
      }
    };

    const clearPointerGesture = () => {
      pointerGesture = null;
    };

    const handleScrollEnd = () => {
      const operation = scrollOperationRef.current;
      if (!operation) return;

      if (operation.timer !== null) {
        window.clearTimeout(operation.timer);
      }
      scrollOperationRef.current = null;

      if (!followingRef.current) return;
      if (exactDistanceFromEnd(scrollElement) > 1) {
        startSmoothScrollToEnd();
      } else {
        setIsAtBottom(true);
      }
    };

    scrollElement.addEventListener("scroll", handleScroll, { passive: true });
    scrollElement.addEventListener("scrollend", handleScrollEnd);
    inputRoot.addEventListener("wheel", handleWheel, { passive: true });
    inputRoot.addEventListener("touchstart", handleTouchStart, {
      passive: true,
    });
    inputRoot.addEventListener("touchmove", handleTouchMove, {
      passive: true,
    });
    inputRoot.addEventListener("touchend", clearTouchGesture, {
      passive: true,
    });
    inputRoot.addEventListener("touchcancel", clearTouchGesture, {
      passive: true,
    });
    scrollElement.addEventListener("keydown", handleKeyDown);
    inputRoot.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", clearPointerGesture);
    window.addEventListener("pointercancel", clearPointerGesture);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        if (followingRef.current) {
          // A smooth jump already has an operation. Let that leg finish and
          // re-read the live end instead of turning it into an abrupt jump.
          if (!scrollOperationRef.current) pinToEnd();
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
      clearReturnToLatest();
      retireScrollOperation(false);
      scrollElement.removeEventListener("scroll", handleScroll);
      scrollElement.removeEventListener("scrollend", handleScrollEnd);
      inputRoot.removeEventListener("wheel", handleWheel);
      inputRoot.removeEventListener("touchstart", handleTouchStart);
      inputRoot.removeEventListener("touchmove", handleTouchMove);
      inputRoot.removeEventListener("touchend", clearTouchGesture);
      inputRoot.removeEventListener("touchcancel", clearTouchGesture);
      scrollElement.removeEventListener("keydown", handleKeyDown);
      inputRoot.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", clearPointerGesture);
      window.removeEventListener("pointercancel", clearPointerGesture);
    };
  }, [
    armReturnToLatest,
    clearReturnToLatest,
    handleScroll,
    pinToEnd,
    retireScrollOperation,
    resumeFollowing,
    startSmoothScrollToEnd,
    stopFollowing,
  ]);

  return { scrollRef, contentRef, isAtBottom, scrollToBottom };
}
