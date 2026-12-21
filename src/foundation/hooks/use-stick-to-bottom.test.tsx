import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStickToBottom } from "@/foundation/hooks/use-stick-to-bottom";

/**
 * jsdom has no layout. The harness supplies scroll geometry, scroll events and
 * an observer that the test can fire in the order a browser would.
 */

type Observer = { callback: ResizeObserverCallback; targets: Element[] };
let observers: Observer[] = [];

class FakeResizeObserver {
  callback: ResizeObserverCallback;
  targets: Element[] = [];

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    observers.push(this);
  }

  observe(target: Element) {
    this.targets.push(target);
  }

  unobserve() {}
  disconnect() {}
}

type Scroller = {
  element: HTMLDivElement;
  setScrollHeight: (value: number) => void;
  resizeBox: (width: number, height: number) => void;
  scrollTop: () => number;
  finishSmoothScrollAt: (value: number) => void;
  moveWithoutInput: (value: number) => void;
  wheel: (deltaY: number) => void;
  key: (key: string) => void;
  scrollToCalls: Array<{ top: number; behavior?: ScrollBehavior }>;
};

type Box = { width: number; height: number };

function installBox(element: HTMLDivElement, box: Box) {
  Object.defineProperty(element, "clientWidth", {
    configurable: true,
    get: () => box.width,
  });
  Object.defineProperty(element, "clientHeight", {
    configurable: true,
    get: () => box.height,
  });
}

function makeScrollable(
  element: HTMLDivElement,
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
    resizeBox: (width: number, nextHeight: number) => {
      box.width = width;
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
  radixScrollArea,
}: {
  onReady: (api: ReturnType<typeof useStickToBottom>) => void;
  box: Box;
  radixScrollArea: boolean;
}) {
  const stick = useStickToBottom();
  onReady(stick);

  const scroller = (
    <div
      ref={(node) => {
        if (node) installBox(node, box);
        stick.scrollRef.current = node;
      }}
      data-radix-scroll-area-viewport={radixScrollArea ? "" : undefined}
      data-testid="scroller"
      data-at-bottom={String(stick.isAtBottom)}
    >
      <div ref={stick.contentRef} data-testid="content">
        <textarea data-testid="editor" />
        <div data-testid="inner-scroller" />
      </div>
    </div>
  );

  return radixScrollArea ? (
    <div data-testid="scroll-root">
      {scroller}
      <div data-testid="scrollbar" />
    </div>
  ) : (
    scroller
  );
}

function renderHarness(
  box: Box = { width: 800, height: 400 },
  scrollHeight = 1000,
  radixScrollArea = false,
) {
  let api: ReturnType<typeof useStickToBottom> | null = null;
  render(
    <Harness
      box={box}
      radixScrollArea={radixScrollArea}
      onReady={(value) => (api = value)}
    />,
  );
  const scrollerElement = document.querySelector<HTMLDivElement>(
    "[data-testid=scroller]",
  );
  if (!scrollerElement || !api) throw new Error("harness did not render");
  const scroller = makeScrollable(scrollerElement, box, scrollHeight);

  return {
    api: api as ReturnType<typeof useStickToBottom>,
    scroller,
    scrollerElement,
    isAtBottom: () => scrollerElement.dataset.atBottom === "true",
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

  it("keeps following when content growth anchors before the observer", () => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();

    scroller.setScrollHeight(1240);
    act(() => scroller.moveWithoutInput(620));

    // The browser moved the view while laying out new content. That is not
    // evidence that the reader asked to stop following.
    expect(isAtBottom()).toBe(true);

    contentChanges();
    expect(scroller.scrollTop()).toBe(840);

    scroller.setScrollHeight(1600);
    contentChanges();
    expect(scroller.scrollTop()).toBe(1200);
  });

  it("keeps following when the observer reports growth before anchoring", () => {
    const { scroller } = renderHarness();
    contentChanges();

    scroller.setScrollHeight(1240);
    contentChanges();
    scroller.moveWithoutInput(820);

    // The later move reports the new position, but it still does not change
    // the reader's choice. The next layout update puts the view at the end.
    expect(scroller.scrollTop()).toBe(820);
    scroller.setScrollHeight(1400);
    contentChanges();
    expect(scroller.scrollTop()).toBe(1000);
  });

  it("stops as soon as the reader uses the wheel to go up", () => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();

    scroller.wheel(-100);
    scroller.moveWithoutInput(200);
    expect(isAtBottom()).toBe(false);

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
    const inner = screen.getByTestId<HTMLDivElement>("inner-scroller");
    installBox(inner, { width: 300, height: 100 });
    Object.defineProperties(inner, {
      scrollHeight: { configurable: true, value: 500 },
      scrollTop: { configurable: true, value: 200 },
    });

    fireEvent.wheel(inner, { deltaY: -100 });

    expect(isAtBottom()).toBe(true);
  });

  it("ignores horizontal touch movement and recognizes a downward finger", () => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();

    fireEvent.touchStart(scroller.element, {
      touches: [{ clientX: 100, clientY: 200 }],
    });
    fireEvent.touchMove(scroller.element, {
      touches: [{ clientX: 40, clientY: 200 }],
    });
    expect(isAtBottom()).toBe(true);

    fireEvent.touchStart(scroller.element, {
      touches: [{ clientX: 100, clientY: 100 }],
    });
    fireEvent.touchMove(scroller.element, {
      touches: [{ clientX: 100, clientY: 180 }],
    });
    expect(isAtBottom()).toBe(false);
  });

  it("recognizes dragging the scrollbar upward", () => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();

    fireEvent.pointerDown(scroller.element, {
      button: 0,
      buttons: 1,
      clientY: 200,
    });
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientY: 160,
    });

    expect(isAtBottom()).toBe(false);
  });

  it("recognizes the separate scrollbar used by the transcript", () => {
    const { isAtBottom } = renderHarness(
      { width: 800, height: 400 },
      1000,
      true,
    );
    contentChanges();

    fireEvent.pointerDown(screen.getByTestId("scrollbar"), {
      button: 0,
      buttons: 1,
      clientY: 200,
    });
    fireEvent.pointerMove(window, {
      buttons: 1,
      clientY: 160,
    });

    expect(isAtBottom()).toBe(false);
  });

  it("does not mistake its own scroll changes for the reader leaving", () => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();

    scroller.setScrollHeight(1600);
    contentChanges();
    scroller.moveWithoutInput(1200);

    expect(isAtBottom()).toBe(true);
  });

  it("keeps following through container resizes in both directions", () => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();

    scroller.resizeBox(600, 300);
    scroller.setScrollHeight(2400);
    act(() => scroller.moveWithoutInput(1500));
    expect(isAtBottom()).toBe(true);
    contentChanges();
    expect(scroller.scrollTop()).toBe(2100);

    scroller.resizeBox(900, 400);
    scroller.setScrollHeight(1400);
    act(() => scroller.moveWithoutInput(300));
    contentChanges();
    expect(scroller.scrollTop()).toBe(1000);
  });

  it("still lets the reader stop following after a resize", () => {
    const { isAtBottom, scroller } = renderHarness();
    contentChanges();

    scroller.resizeBox(600, 300);
    scroller.setScrollHeight(2400);
    scroller.moveWithoutInput(1500);
    contentChanges();
    scroller.wheel(-100);
    scroller.moveWithoutInput(900);

    expect(isAtBottom()).toBe(false);
    scroller.setScrollHeight(3000);
    contentChanges();
    expect(scroller.scrollTop()).toBe(900);
  });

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

    act(() => scroller.finishSmoothScrollAt(600));
    expect(scroller.scrollToCalls).toEqual([
      { top: 1000, behavior: "smooth" },
      { top: 1600, behavior: "smooth" },
    ]);

    act(() => scroller.finishSmoothScrollAt(1200));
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

      act(() => vi.advanceTimersByTime(200));

      expect(scroller.scrollToCalls).toEqual([
        { top: 1000, behavior: "smooth" },
        { top: 1600, behavior: "smooth" },
      ]);

      scroller.finishSmoothScrollAt(1200);
      expect(scroller.scrollTop()).toBe(1200);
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
    act(() => scroller.finishSmoothScrollAt(600));

    expect(scroller.scrollTop()).toBe(600);
    expect(scroller.scrollToCalls).toHaveLength(callCount);
    expect(isAtBottom()).toBe(false);
  });

  it("still answers scrollToBottom directly and from reduced-motion users", () => {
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
    vi.unstubAllGlobals();
    const { api, scroller } = renderHarness();

    act(() => api.scrollToBottom());

    expect(scroller.scrollTop()).toBe(600);
  });

  it("ignores a scroll from a container that has gone away", () => {
    let api: ReturnType<typeof useStickToBottom> | null = null;
    let detached: HTMLDivElement | null = null;

    const WithOptionalScroller = ({ show }: { show: boolean }) => {
      const stick = useStickToBottom();
      api = stick;
      return (
        <div>
          {show ? (
            <div
              ref={(node) => {
                stick.scrollRef.current = node;
                if (node) detached = node;
              }}
            />
          ) : null}
          <div ref={stick.contentRef} />
        </div>
      );
    };

    const { rerender } = render(<WithOptionalScroller show />);
    expect(api).not.toBeNull();

    rerender(<WithOptionalScroller show={false} />);
    expect(() =>
      (detached as unknown as HTMLDivElement).dispatchEvent(
        new Event("scroll"),
      ),
    ).not.toThrow();
  });
});
