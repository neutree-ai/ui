import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSeedOnce } from "./use-seed-once";

type Props = { isFetchedAfterMount: boolean; ready: boolean };

function renderSeed(initial: Props) {
  const seed = vi.fn();
  const view = renderHook(
    ({ isFetchedAfterMount, ready }: Props) =>
      useSeedOnce({ isFetchedAfterMount }, ready, seed),
    { initialProps: initial },
  );
  return { seed, rerender: view.rerender };
}

describe("useSeedOnce", () => {
  it("waits for a fetch since mount, not the cached copy", () => {
    const { seed, rerender } = renderSeed({
      isFetchedAfterMount: false,
      ready: true,
    });
    expect(seed).not.toHaveBeenCalled();

    rerender({ isFetchedAfterMount: true, ready: true });
    expect(seed).toHaveBeenCalledTimes(1);
  });

  it("waits until ready, then seeds only once", () => {
    const { seed, rerender } = renderSeed({
      isFetchedAfterMount: true,
      ready: false,
    });
    expect(seed).not.toHaveBeenCalled();

    rerender({ isFetchedAfterMount: true, ready: true });
    rerender({ isFetchedAfterMount: true, ready: false });
    rerender({ isFetchedAfterMount: true, ready: true });
    expect(seed).toHaveBeenCalledTimes(1);
  });
});
