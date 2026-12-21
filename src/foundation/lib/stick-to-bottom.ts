/**
 * How far from the bottom still counts as "at the bottom", in pixels.
 *
 * A conversation that is being read at the bottom is almost never scrolled to
 * the exact pixel: trackpads land on fractional offsets, a wheel notch can stop
 * a few pixels short, and markdown that re-wraps after a font settles moves the
 * target. Treating those as "the user scrolled away" would stop the view from
 * following, which is the behaviour this exists to provide — so the judgement
 * is deliberately a little loose.
 */
export const STICK_TO_BOTTOM_THRESHOLD_PX = 24;

/**
 * How far from an edge still counts as exactly on it: browsers round
 * `scrollTop` and the box sizes separately, so they can disagree by a pixel.
 *
 * Unlike the tolerance above, this answers whether there is anywhere left to
 * scroll, not whether the reader is reading the latest content.
 */
const EDGE_ROUNDING_PX = 1;

/** Shorter finger movements are too small to tell a drag's axis from. */
const TOUCH_AXIS_LOCK_PX = 6;

export type ScrollDirection = "up" | "down";

type ScrollMetrics = {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
};

/**
 * Whether a scroll container is parked at its end.
 *
 * Content shorter than the container counts as being at the bottom: there is
 * nowhere to scroll, so the reader is already looking at the latest content, and
 * a view that has not started following yet (an empty conversation, a single
 * short exchange) should follow as soon as it grows.
 */
export function isScrolledToBottom(
  { scrollTop, scrollHeight, clientHeight }: ScrollMetrics,
  thresholdPx: number = STICK_TO_BOTTOM_THRESHOLD_PX,
): boolean {
  if (scrollHeight <= clientHeight) return true;
  return scrollHeight - clientHeight - scrollTop <= thresholdPx;
}

/** Whether a scroll container has anywhere left to go in a direction. */
export function canScroll(
  metrics: ScrollMetrics,
  direction: ScrollDirection,
): boolean {
  if (direction === "up") return metrics.scrollTop > EDGE_ROUNDING_PX;
  return !isScrolledToBottom(metrics, EDGE_ROUNDING_PX);
}

/** The direction a key scrolls a focused container, or null if it does not. */
export function directionFromScrollKey(
  event: Pick<
    KeyboardEvent,
    "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey"
  >,
): ScrollDirection | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;

  switch (event.key) {
    case " ":
      return event.shiftKey ? "up" : "down";
    case "PageUp":
    case "ArrowUp":
    case "Home":
      return "up";
    case "PageDown":
    case "ArrowDown":
    case "End":
      return "down";
    default:
      return null;
  }
}

/** The axis a finger is dragging along, or null while it is too early to say. */
export function touchAxis(
  deltaX: number,
  deltaY: number,
): "horizontal" | "vertical" | null {
  const x = Math.abs(deltaX);
  const y = Math.abs(deltaY);
  if (Math.max(x, y) < TOUCH_AXIS_LOCK_PX) return null;
  return x > y ? "horizontal" : "vertical";
}
