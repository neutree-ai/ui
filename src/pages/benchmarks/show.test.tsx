import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeBenchmark,
  makeLevel,
  makeLevels,
  makeUnmeasuredLevel,
} from "@/domains/benchmark/testing/builders";
import type { Benchmark } from "@/domains/benchmark/types";

const { useShow, useList } = vi.hoisted(() => ({
  useShow: vi.fn(),
  useList: vi.fn(),
}));
vi.mock("@refinedev/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@refinedev/core")>()),
  useShow,
  useList,
}));
vi.mock("@/domains/benchmark/components/BenchmarkActions", () => ({
  BenchmarkCancelProvider: ({ children }: { children: React.ReactNode }) =>
    children,
  BenchmarkCancelAction: () => null,
  BenchmarkCancelButton: () => null,
  useBenchmarkDeleteConfirmation: () => ({}),
}));
vi.mock("@/domains/benchmark/components/LevelCharts", () => ({
  LevelCharts: () => "charts",
}));
vi.mock("@/foundation/scene/ShowButton", () => ({
  ShowButton: ({ children }: { children: React.ReactNode }) => (
    <a href="#x">{children}</a>
  ),
}));
vi.mock("@/foundation/scene/CreateButton", () => ({
  CreateButton: ({ children }: { children: React.ReactNode }) => (
    <button type="button">{children}</button>
  ),
}));
vi.mock("@/foundation/scene/ShowPage", () => {
  const ShowPage = ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  );
  ShowPage.ObjectHeader = ({ title }: { title: string }) => <h1>{title}</h1>;
  ShowPage.Row = ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  );
  ShowPage.Meta = () => null;
  return { ShowPage };
});

import { BenchmarksShow } from "./show";

const show = (benchmark: Benchmark) => {
  useShow.mockReturnValue({ query: { data: { data: benchmark } } });
  render(<BenchmarksShow />);
};
const open = (title: string) =>
  fireEvent.click(screen.getByRole("button", { name: new RegExp(title) }));

beforeEach(() => {
  useShow.mockReset();
  useList.mockReset();
  useList.mockReturnValue({ data: { data: [] } });
});

describe("BenchmarksShow", () => {
  it("leads with the peak and the turning point", () => {
    show(
      makeBenchmark({
        status: {
          phase: "Succeeded",
          levels: makeLevels(1000, 3000, 3100, 3200),
        },
      }),
    );
    // The turning point is a headline figure and marks its row of the table.
    screen.getByText("benchmarks.values.concurrency:8");
    const marked = screen
      .getAllByRole("row")
      .filter((row) =>
        row.textContent?.includes("benchmarks.summary.turningPoint"),
      );
    expect(marked.map((row) => row.textContent?.slice(0, 1))).toEqual(["8"]);
    screen.getByText("charts");
    // Peak in the summary; P99 of TTFT and TPOT in one table.
    expect(screen.getAllByText("benchmarks.stats.p99")).toHaveLength(2);
    screen.getByText("benchmarks.sections.levels");
  });

  it("says at or above which concurrency the turning point lies when throughput still rises", () => {
    show(makeBenchmark());
    screen.getByText("benchmarks.values.concurrencyAtLeast:8");
    // No row is the turning point: only the headline label names it.
    expect(screen.getAllByText("benchmarks.summary.turningPoint")).toHaveLength(
      1,
    );
  });

  it("shows a P99 of few samples, and no cache hit rate the engine did not report", () => {
    show(
      makeBenchmark({
        status: {
          phase: "Succeeded",
          levels: [
            makeLevel({ requests: 20, succeeded: 20, cache_hit_ratio: null }),
          ],
        },
      }),
    );
    screen.getByText("300");
    expect(screen.getAllByTestId("empty-value").length).toBeGreaterThan(0);
  });

  it("names the levels that are not counted", () => {
    show(
      makeBenchmark({
        status: {
          phase: "Succeeded",
          levels: [
            ...makeLevels(1000, 2000),
            makeUnmeasuredLevel({
              concurrency: 32,
              state: "failed",
              failed: 5,
            }),
          ],
        },
      }),
    );
    screen.getByText("benchmarks.summary.excluded:32");
  });

  it("explains a failure without a conclusion and keeps the finished levels", () => {
    show(
      makeBenchmark({
        status: {
          phase: "Failed",
          reason: "JobFailed",
          error_message: "exit code 137",
          levels: [
            makeLevel(),
            makeUnmeasuredLevel({ concurrency: 8, state: "incomplete" }),
          ],
        },
      }),
    );
    screen.getByText("benchmarks.failure.jobFailed");
    screen.getByText("exit code 137");
    screen.getByRole("button", { name: "benchmarks.create" });
    screen.getByText("benchmarks.sections.levels");
    expect(screen.queryByText("benchmarks.summary.peak")).toBeNull();
  });

  it("shows the most frequent error of a level", () => {
    show(
      makeBenchmark({
        status: {
          phase: "Succeeded",
          levels: [
            makeLevel({
              succeeded: 880,
              failed: 120,
              error: { status: 503, message: "queue is full", count: 90 },
            }),
          ],
        },
      }),
    );
    screen.getByText("88%");
    fireEvent.click(screen.getByText("benchmarks.table.showError"));
    screen.getByText(/HTTP 503\s+queue is full/);
  });

  it("shows the progress of the running level", () => {
    show(
      makeBenchmark({
        status: {
          phase: "Running",
          levels: [
            makeLevel(),
            makeUnmeasuredLevel({
              concurrency: 8,
              requests: 80,
              state: "running",
              succeeded: 35,
            }),
          ],
        },
      }),
    );
    screen.getByText("benchmarks.progress.level:2,2,8,35,80");
    screen.getByRole("progressbar");
  });

  it.each([
    { sha: "same", link: true },
    { sha: "other", link: false },
  ])(
    "links the dataset while its contents are the same: $link",
    ({ sha, link }) => {
      useList.mockReturnValue({
        data: { data: [{ status: { content_sha256: sha } }] },
      });
      show(
        makeBenchmark({
          status: {
            phase: "Succeeded",
            levels: makeLevels(1000),
            dataset: { name: "sharegpt", content_sha256: "same" },
          },
        }),
      );
      open("benchmarks.sections.conditions");
      expect(screen.queryByRole("link", { name: "sharegpt" }) !== null).toBe(
        link,
      );
    },
  );

  it("polls until the phase is final", () => {
    show(makeBenchmark());
    const [{ queryOptions }] = useShow.mock.calls[0];
    const { refetchInterval } = queryOptions;
    expect(refetchInterval({ data: makeBenchmark({ status: null }) })).toBe(
      3000,
    );
    expect(refetchInterval({ data: makeBenchmark() })).toBe(false);
  });
});
