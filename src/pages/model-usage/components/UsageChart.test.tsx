import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { chartCategoryMark } from "@/foundation/role/chart-palette";
import {
  DayTooltip,
  shortLabel,
  TrendTooltip,
} from "@/pages/model-usage/components/UsageChart";
import type { UsageSeries } from "@/pages/model-usage/lib/usage-series";

const series = (
  key: string,
  name: string,
  description: string | null = null,
): UsageSeries => ({
  key,
  name,
  description,
  prompt: 0,
  completion: 0,
  total: 0,
});

const meta = new Map([
  ["key-1", series("key-1", "Key one", "owned by ops")],
  ["key-2", series("key-2", "Key two")],
  ["__other", series("__other", "Other 7 API keys")],
]);

describe("shortLabel", () => {
  it("shortens a long axis label but leaves a short one alone", () => {
    expect(shortLabel("3402")).toBe("3402");
    expect(shortLabel("svc-reporting-pipeline-prod")).toBe("svc-repo…");
  });
});

describe("TrendTooltip", () => {
  it("renders nothing without an active payload", () => {
    const { container } = render(
      <TrendTooltip meta={meta} active={false} payload={[]} />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("renders nothing when every series is zero", () => {
    const { container } = render(
      <TrendTooltip
        meta={meta}
        active
        label="2026-09-07"
        payload={[
          { dataKey: "key-1", value: 0, color: "blue" },
          { dataKey: "key-2", value: 0, color: "green" },
        ]}
      />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("orders contributors by size, keeps 'other' last, and totals them", () => {
    const day = {
      date: "2026-09-07",
      __other: 5,
      "key-2": 30,
      "key-1": 60,
      "key-unknown": 2,
    };
    render(
      <TrendTooltip
        meta={meta}
        active
        label="2026-09-07"
        payload={[
          { dataKey: "__other", value: 5, color: "grey", payload: day },
          { dataKey: "key-2", value: 30, color: "green", payload: day },
          { dataKey: "key-1", value: 60, color: "blue", payload: day },
          // A series recharts reports with no dataKey at all, and one that is
          // not in the metadata map: both have to render as their raw key.
          { color: "red", payload: day },
          { dataKey: "key-unknown", value: 2, color: "red", payload: day },
        ]}
      />,
    );

    const rows = screen.getAllByText(
      /Key one|Key two|Other 7 API keys|key-unknown/,
    );
    // Contributors by size, then "other" pinned last even though its total is
    // larger than the smallest contributor's.
    expect(rows.map((row) => row.textContent)).toEqual([
      "Key one · owned by ops",
      "Key two",
      "key-unknown",
      "Other 7 API keys",
    ]);
    // The footer totals the day over the chart's series: 60 + 30 + 5. A key
    // outside the chart's series counts toward no total.
    screen.getByText("model_usage.daily.tooltip.total");
    expect(
      screen.queryByText("model_usage.daily.tooltip.overlapNote"),
    ).toBeNull();
    screen.getByText("95");
  });
});

describe("TrendTooltip with overlapping series", () => {
  const overlapMeta = new Map<string, UsageSeries>([
    ["dept", { ...series("dept", "Dept"), kind: "department" }],
    ["ops", { ...series("ops", "Ops"), kind: "department" }],
    [
      "team:t",
      { ...series("team:t", "Infra"), kind: "team", excludeFromTotal: true },
    ],
  ]);
  const day = { date: "2026-11-04", dept: 495, ops: 5, "team:t": 180 };

  it("tags each name with its type and names the total the platform's", () => {
    render(
      <TrendTooltip
        meta={overlapMeta}
        overlapping
        active
        label="2026-11-04"
        payload={[
          { dataKey: "dept", value: 495, color: "blue", payload: day },
          { dataKey: "ops", value: 5, color: "red", payload: day },
          { dataKey: "team:t", value: 180, color: "green", payload: day },
        ]}
      />,
    );

    within(screen.getByText("Infra").parentElement as HTMLElement).getByText(
      "model_usage.group.kinds.Team",
    );
    screen.getByText("180");
    screen.getByText("model_usage.daily.tooltip.platformTotal");
    screen.getByText("model_usage.daily.tooltip.overlapNote");
    screen.getByText("500");
    expect(screen.queryByText("680")).toBeNull();
  });

  it("keeps the total of the day when a line is hidden in the legend", () => {
    // Recharts leaves hidden lines out of the payload; "ops" is hidden.
    render(
      <TrendTooltip
        meta={overlapMeta}
        overlapping
        active
        label="2026-11-04"
        payload={[
          { dataKey: "dept", value: 495, color: "blue", payload: day },
          { dataKey: "team:t", value: 180, color: "green", payload: day },
        ]}
      />,
    );

    expect(screen.queryByText("Ops")).toBeNull();
    screen.getByText("500");
  });
});

describe("DayTooltip", () => {
  it("renders nothing when no category is hovered", () => {
    const { container } = render(<DayTooltip active payload={[]} />);
    expect(container.innerHTML).toBe("");

    const inactive = render(<DayTooltip active={false} />);
    expect(inactive.container.innerHTML).toBe("");
  });

  it("names the category and splits prompt from completion", () => {
    render(
      <DayTooltip
        active
        payload={[
          {
            payload: {
              ...series("key-1", "Key one", "owned by ops"),
              label: "Key one",
              promptFill: "var(--nt-chart-cat-1)",
              completionFill: "var(--nt-chart-cat-1)",
              promptMark: chartCategoryMark(0),
              completionMark: chartCategoryMark(0),
              prompt: 80,
              completion: 20,
              total: 100,
            },
          },
        ]}
      />,
    );

    screen.getByText("Key one · owned by ops");
    screen.getByText("model_usage.promptTokens");
    screen.getByText("80");
    screen.getByText("model_usage.completionTokens");
    screen.getByText("20");
    screen.getByText("100");
  });

  it("falls back to the name when the key has no description", () => {
    render(
      <DayTooltip
        active
        payload={[
          {
            payload: {
              ...series("key-2", "Key two"),
              label: "Key two",
              promptFill: "var(--nt-chart-cat-2)",
              completionFill: "var(--nt-chart-cat-2)",
              promptMark: chartCategoryMark(1),
              completionMark: chartCategoryMark(1),
            },
          },
        ]}
      />,
    );

    const title = screen.getByText("Key two");
    expect(within(title).queryByText("·")).toBeNull();
  });
});
