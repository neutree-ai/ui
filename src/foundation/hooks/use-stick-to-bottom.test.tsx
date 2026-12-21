import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStickToBottom } from "@/foundation/hooks/use-stick-to-bottom";

/**
 * jsdom has no layout. The harness supplies scroll geometry, scroll events and
 * an observer that the test can fire in the order a browser would.
 */

type Observer = { callback: ResizeObserverCallback };
let observers: Observer[] = [];

class FakeResizeObserver {
  callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    observers.push(this);
  }

  observe() {}
  unobserve() {}
  disconnect() {}
}

type Scroller = {
  element: HTMLElement;
  setScrollHeight: (value: number) => void;
  resizeBox: (height: number) => void;
  scrollTop: () => number;
  finishSmoothScrollAt: (value: number) => void;
  moveWithoutInput: (value: number) => void;
  wheel: (deltaY: number) => void;
  key: (key: string) => void;
  scrollToCalls: Array<{ top: number; behavior?: ScrollBehavior }>;
};

/** Shared with the test, so it can resize the box after the first render. */
type Box = { height: number };

function installBox(element: HTMLElement, box: Box) {
  Object.defineProperty(element, "clientHeight", {
    configurable: true,
    get: () => box.height,
  });
}

function makeScrollable(
  element: HTMLElement,
  box: Box,
  scrollHeight: number,
): Scroller {
  let top = 0;
  let height = scrollHeight;
  const maxTop = () => Math.max(0, height - box.height);
  const scrollToCalls: Array<{ top: number; behavior?: ScrollBehavior }> = [];

  const setTop = (value: number) => {
    const next = Math.min(Math.max(0, value), maxTop());
    if (next === top) return;
    top = next;
    element.dispatchEvent(new Event("scroll"));
  };

  installBox(element, box);
  Object.defineProperty(element, "scrollHeight", {
    configurable: true,
    get: () => height,
  });
  Object.defineProperty(element, "scrollTop", {
    configurable: true,
    get: () => top,
    set: setTop,
  });
  element.scrollTo = ((options: ScrollToOptions) => {
    scrollToCalls.push({ top: options.top ?? 0, behavior: options.behavior });
  }) as typeof element.scrollTo;

  return {
    element,
    setScrollHeight: (value: number) => {
      height = value;
    },
    resizeBox: (nextHeight: number) => {
      box.height = nextHeight;
    },
    scrollTop: () => top,
    finishSmoothScrollAt: (value: number) => {
      act(() => {
        setTop(value);
        element.dispatchEvent(new Event("scrollend"));
      });
    },
    moveWithoutInput: (value: number) => {
      act(() => setTop(value));
    },
    wheel: (deltaY: number) => {
      fireEvent.wheel(element, { deltaY });
    },
    key: (key: string) => {
      fireEvent.keyDown(element, { key });
    },
    scrollToCalls,
  };
}

function Harness({
  onReady,
  box,
  separateScrollbar,
}: {
  onReady: (api: ReturnType<typeof useStickToBottom>) => void;
  box: Box;
  separateScrollbar: boolean;
}) {
  const stick = useStickToBottom();
  onReady(stick);

  const scroller = (
    <div
      ref={(node) => {
        if (node) installBox(node, box);
        stick.scrollRef.current = node;
      }}
      data-testid="scroller"
      data-at-bottom={String(stick.isAtBottom)}
    >
      <div ref={stick.contentRef} data-testid="content">
        <textarea data-testid="editor" />
        <div data-testid="inner-scroller" />
      </div>
    </div>
  );

  return separateScrollbar ? (
    <div ref={stick.rootRef}>
      {scroller}
      <div data-testid="scrollbar" />
    </div>
  ) : (
    scroller
  );
}

function renderHarness({ separateScrollbar = false } = {}) {
  const box = { height: 400 };
  let api: ReturnType<typeof useStickToBottom> | null = null;
  render(
    <Harness
      box={box}
      separateScrollbar={separateScrollbar}
      onReady={(value) => (api = value)}
    />,
  );
  if (!api) throw new Error("harness did not render");
  const element = screen.getByTestId("scroller");

  return {
    api: api as ReturnType<typeof useStickToBottom>,
    scroller: makeScrollable(element, box, 1000),
    isAtBottom: () => element.dataset.atBottom === "true",
  };
}

function contentChanges() {
  act(() => {
    for (const observer of observers) {
      observer.callback([], observer as unknown as ResizeObserver);
    }
  });
}

beforeEach(() => {
  observers = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useStickToBottom", () => {
  it("opens at the latest content", () => {
    const { scroller } = renderHarness();

    contentChanges();

    expect(scroller.scrollTop()).toBe(600);
  });

  // The browser moves the view while laying out new content or a new box. None
  // of that is evidence that the reader asked to stop following.
  it.each([
    { change: "content growth", box: 400, height: 1240, anchor: 620, end: 840 },
    {
      change: "a smaller box",
      box: 300,
      height: 2400,
      anchor: 1500,
      end: 2100,
    },
    { change: "a larger box", box: 500, height: 900, anchor: 300, end: 400 },
  ])(
    "keeps following when $change moves the view first",
    ({ box, height, anchor, end }) => {
      const { isAtBottom, scroller } = renderHarness();
      contentChanges();

      scroller.resizeBox(box);
      scroller.setScrollHeight(height);
      scroller.moveWithoutInput(anchor);
      expect(isAtBottom()).toBe(true);

      contentChanges();
      expect(scroller.scrollTop()).toBe(end);
    },
  );

  it("keeps following when the view moves after the observer reports growth", () => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();

    scroller.setScrollHeight(1240);
    contentChanges();
    scroller.moveWithoutInput(700);
    expect(isAtBottom()).toBe(true);

    scroller.setScrollHeight(1400);
    contentChanges();
    expect(scroller.scrollTop()).toBe(1000);
  });

  it("stops as soon as the reader uses the wheel to go up", () => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();

    scroller.wheel(-100);
    expect(isAtBottom()).toBe(false);

    scroller.moveWithoutInput(200);
    scroller.setScrollHeight(1800);
    contentChanges();
    expect(scroller.scrollTop()).toBe(200);
  });

  it("resumes after the same downward gesture reaches the latest content", () => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();
    scroller.wheel(-100);
    scroller.moveWithoutInput(200);

    scroller.wheel(100);
    scroller.moveWithoutInput(600);

    expect(isAtBottom()).toBe(true);
    scroller.setScrollHeight(2000);
    contentChanges();
    expect(scroller.scrollTop()).toBe(1600);
  });

  it("resumes on a downward wheel when the view never left the end", () => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();
    scroller.wheel(-100);

    scroller.wheel(100);

    expect(isAtBottom()).toBe(true);
  });

  it("does not resume just because the page moved back to the end", () => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();
    scroller.wheel(-100);
    scroller.moveWithoutInput(200);

    // No matching explicit input. This may be another browser adjustment.
    scroller.moveWithoutInput(600);

    scroller.setScrollHeight(1200);
    contentChanges();
    expect(scroller.scrollTop()).toBe(600);
    expect(isAtBottom()).toBe(false);
  });

  it("recognizes scroll keys and ignores keys typed in the editor", () => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();

    fireEvent.keyDown(screen.getByTestId("editor"), { key: "PageUp" });
    scroller.moveWithoutInput(200);
    expect(isAtBottom()).toBe(true);
    contentChanges();
    expect(scroller.scrollTop()).toBe(600);

    scroller.key("PageUp");
    scroller.moveWithoutInput(200);
    expect(isAtBottom()).toBe(false);
  });

  it("lets an inner vertical scroller consume a wheel gesture", () => {
    const { isAtBottom } = renderHarness();
    contentChanges();
    const inner = screen.getByTestId("inner-scroller");
    const innerScroller = makeScrollable(inner, { height: 100 }, 500);
    innerScroller.moveWithoutInput(200);

    fireEvent.wheel(inner, { deltaY: -100 });

    expect(isAtBottom()).toBe(true);
  });

  it.each([
    { gesture: "a finger dragged down", x: 100, y: 180, following: false },
    // Drifts down, as a sideways swipe does.
    { gesture: "a sideways swipe", x: 40, y: 120, following: true },
  ])("after $gesture, following is $following", ({ x, y, following }) => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();

    fireEvent.touchStart(scroller.element, {
      touches: [{ clientX: 100, clientY: 100 }],
    });
    fireEvent.touchMove(scroller.element, {
      touches: [{ clientX: x, clientY: y }],
    });

    expect(isAtBottom()).toBe(following);
  });

  it.each([
    { scrollbar: "its own", testId: "scroller", separateScrollbar: false },
    { scrollbar: "a separate", testId: "scrollbar", separateScrollbar: true },
  ])(
    "stops when $scrollbar scrollbar is dragged up",
    ({ testId, separateScrollbar }) => {
      const { isAtBottom } = renderHarness({ separateScrollbar });
      contentChanges();

      fireEvent.pointerDown(screen.getByTestId(testId), {
        button: 0,
        buttons: 1,
        clientY: 200,
      });
      fireEvent.pointerMove(window, { buttons: 1, clientY: 160 });

      expect(isAtBottom()).toBe(false);
    },
  );

  it("keeps the Latest target when content grows during its smooth scroll", () => {
    const { api, isAtBottom, scroller } = renderHarness();
    contentChanges();
    scroller.wheel(-100);
    scroller.moveWithoutInput(100);

    act(() => api.scrollToBottom("smooth"));
    expect(scroller.scrollToCalls).toEqual([{ top: 1000, behavior: "smooth" }]);

    scroller.setScrollHeight(1600);
    contentChanges();

    // Growth advances the target without replacing the smooth motion with an
    // abrupt jump.
    expect(scroller.scrollTop()).toBe(100);
    expect(scroller.scrollToCalls).toHaveLength(1);

    scroller.finishSmoothScrollAt(600);
    expect(scroller.scrollToCalls).toEqual([
      { top: 1000, behavior: "smooth" },
      { top: 1600, behavior: "smooth" },
    ]);

    scroller.finishSmoothScrollAt(1200);
    expect(scroller.scrollTop()).toBe(1200);
    expect(isAtBottom()).toBe(true);

    scroller.setScrollHeight(2000);
    contentChanges();
    expect(scroller.scrollTop()).toBe(1600);
  });

  it("uses a quiet scroll stream when scrollend is unavailable", () => {
    vi.useFakeTimers();
    try {
      const { api, scroller } = renderHarness();
      contentChanges();
      scroller.wheel(-100);
      scroller.moveWithoutInput(100);

      act(() => api.scrollToBottom("smooth"));
      scroller.setScrollHeight(1600);
      contentChanges();

      // Each scroll event says the animation is still travelling.
      vi.advanceTimersByTime(150);
      scroller.moveWithoutInput(600);
      vi.advanceTimersByTime(150);
      expect(scroller.scrollToCalls).toHaveLength(1);

      vi.advanceTimersByTime(50);
      expect(scroller.scrollToCalls).toEqual([
        { top: 1000, behavior: "smooth" },
        { top: 1600, behavior: "smooth" },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("lets the reader stop Latest immediately and ignores its late completion", () => {
    const { api, isAtBottom, scroller } = renderHarness();
    contentChanges();
    scroller.wheel(-100);
    scroller.moveWithoutInput(100);

    act(() => api.scrollToBottom("smooth"));
    scroller.wheel(-100);
    scroller.moveWithoutInput(40);

    expect(isAtBottom()).toBe(false);
    expect(scroller.scrollToCalls.at(-1)).toEqual({
      top: 100,
      behavior: "instant",
    });

    const callCount = scroller.scrollToCalls.length;
    scroller.setScrollHeight(1800);
    contentChanges();
    scroller.finishSmoothScrollAt(600);

    expect(scroller.scrollTop()).toBe(600);
    expect(scroller.scrollToCalls).toHaveLength(callCount);
    expect(isAtBottom()).toBe(false);
  });

  it("jumps without animation for readers who prefer reduced motion", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
    }));
    const { api, scroller } = renderHarness();
    contentChanges();
    scroller.wheel(-100);
    scroller.moveWithoutInput(100);

    act(() => api.scrollToBottom("smooth"));

    expect(scroller.scrollToCalls).toHaveLength(0);
    expect(scroller.scrollTop()).toBe(600);
  });

  it("does nothing when there is no scroll container", () => {
    const WithoutRefs = () => {
      const stick = useStickToBottom();
      return (
        <div data-at-bottom={String(stick.isAtBottom)}>
          <button type="button" onClick={() => stick.scrollToBottom()}>
            latest
          </button>
        </div>
      );
    };

    render(<WithoutRefs />);
    fireEvent.click(screen.getByRole("button", { name: "latest" }));

    expect(
      document
        .querySelector("[data-at-bottom]")
        ?.getAttribute("data-at-bottom"),
    ).toBe("true");
  });

  it("still answers scrollToBottom where ResizeObserver does not exist", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    const { api, scroller } = renderHarness();

    act(() => api.scrollToBottom());

    expect(scroller.scrollTop()).toBe(600);
  });
});
