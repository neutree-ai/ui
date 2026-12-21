import { describe, expect, it } from "vitest";
import {
  canScroll,
  directionFromScrollKey,
  isScrolledToBottom,
  STICK_TO_BOTTOM_THRESHOLD_PX,
  touchAxis,
} from "@/foundation/lib/stick-to-bottom";

describe("isScrolledToBottom", () => {
  it("is true at the end of a scrollable container", () => {
    expect(
      isScrolledToBottom({
        scrollTop: 600,
        scrollHeight: 1000,
        clientHeight: 400,
      }),
    ).toBe(true);
  });

  it("is false when the reader is above the end", () => {
    expect(
      isScrolledToBottom({
        scrollTop: 420,
        scrollHeight: 1000,
        clientHeight: 400,
      }),
    ).toBe(false);
  });

  it("tolerates the few pixels a reader at the bottom usually sits off by", () => {
    const nearEnd = {
      scrollTop: 600 - STICK_TO_BOTTOM_THRESHOLD_PX + 1,
      scrollHeight: 1000,
      clientHeight: 400,
    };
    const beyondTolerance = {
      scrollTop: 600 - STICK_TO_BOTTOM_THRESHOLD_PX - 1,
      scrollHeight: 1000,
      clientHeight: 400,
    };

    expect(isScrolledToBottom(nearEnd)).toBe(true);
    expect(isScrolledToBottom(beyondTolerance)).toBe(false);
  });

  it("honours a caller-supplied tolerance", () => {
    const metrics = { scrollTop: 560, scrollHeight: 1000, clientHeight: 400 };

    expect(isScrolledToBottom(metrics, 0)).toBe(false);
    expect(isScrolledToBottom(metrics, 40)).toBe(true);
  });

  it("counts content that does not scroll as being at the bottom", () => {
    expect(
      isScrolledToBottom({
        scrollTop: 0,
        scrollHeight: 300,
        clientHeight: 400,
      }),
    ).toBe(true);
    expect(
      isScrolledToBottom({
        scrollTop: 0,
        scrollHeight: 400,
        clientHeight: 400,
      }),
    ).toBe(true);
  });

  it("stays at the bottom when the container is over-scrolled", () => {
    // Elastic overscroll (trackpad, iOS) reports scrollTop beyond the end.
    expect(
      isScrolledToBottom({
        scrollTop: 700,
        scrollHeight: 1000,
        clientHeight: 400,
      }),
    ).toBe(true);
  });
});

describe("canScroll", () => {
  it.each([
    { scrollTop: 0, up: false, down: true },
    { scrollTop: 1, up: false, down: true },
    { scrollTop: 2, up: true, down: true },
    { scrollTop: 598, up: true, down: true },
    { scrollTop: 599, up: true, down: false },
    { scrollTop: 600, up: true, down: false },
  ])(
    "at $scrollTop of 600 -> up: $up, down: $down",
    ({ scrollTop, up, down }) => {
      const metrics = { scrollTop, scrollHeight: 1000, clientHeight: 400 };

      expect(canScroll(metrics, "up")).toBe(up);
      expect(canScroll(metrics, "down")).toBe(down);
    },
  );
});

describe("directionFromScrollKey", () => {
  const press = (key: string, modifiers = {}) =>
    directionFromScrollKey({
      key,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      ...modifiers,
    });

  it.each([
    ["PageUp", "up"],
    ["ArrowUp", "up"],
    ["Home", "up"],
    ["PageDown", "down"],
    ["ArrowDown", "down"],
    ["End", "down"],
    [" ", "down"],
    ["a", null],
  ])("reads %j as %s", (key, direction) => {
    expect(press(key)).toBe(direction);
  });

  it("reads shift+space as up", () => {
    expect(press(" ", { shiftKey: true })).toBe("up");
  });

  it.each(["altKey", "ctrlKey", "metaKey"])(
    "leaves %s shortcuts alone",
    (modifier) => {
      expect(press("ArrowUp", { [modifier]: true })).toBeNull();
    },
  );
});

describe("touchAxis", () => {
  it.each([
    { x: 5, y: -5, axis: null },
    { x: 0, y: 6, axis: "vertical" },
    { x: 3, y: -40, axis: "vertical" },
    { x: -40, y: 10, axis: "horizontal" },
  ])("($x, $y) -> $axis", ({ x, y, axis }) => {
    expect(touchAxis(x, y)).toBe(axis);
  });
});
