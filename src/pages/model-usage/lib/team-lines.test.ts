import { expect, it } from "vitest";
import { teamChartView, withTeamLines } from "./team-lines";
import {
  dayTotal,
  OTHER_SERIES_KEY,
  OTHER_TEAMS_SERIES_KEY,
  type UsageSeries,
} from "./usage-series";

const series = (key: string, total: number): UsageSeries => ({
  key,
  name: key.toUpperCase(),
  description: null,
  prompt: 0,
  completion: 0,
  total,
});

// Seven Teams with usage: five get a line, two fold.
const teams = [70, 60, 50, 40, 30, 20, 10, 0].map((n, i) => series(`t${i}`, n));

const chart = () =>
  withTeamLines({
    departments: {
      series: [
        series("rd", 90),
        series("none", 5),
        series(OTHER_SERIES_KEY, 5),
      ],
      points: [{ date: "2026-11-01", rd: 90, none: 5, [OTHER_SERIES_KEY]: 5 }],
    },
    untagged: ["none"],
    teams,
    teamPoints: (folded) => [
      {
        date: "2026-11-01",
        ...Object.fromEntries(folded.map((s) => [s.key, s.total])),
      },
    ],
    isScenario: (key) => key === "t1",
    t: (key, options) => `${key.split(".").pop()}:${options?.n}`,
  });

it("tags departments, Teams and scenarios with their type, and folds the smaller Teams", () => {
  expect(chart().series.map((s) => [s.name, s.kind])).toEqual([
    ["RD", "department"],
    ["NONE", undefined],
    [OTHER_SERIES_KEY.toUpperCase(), undefined],
    ["T0", "team"],
    ["T1", "scenario"],
    ["T2", "team"],
    ["T3", "team"],
    ["T4", "team"],
    ["otherTeams:2", undefined],
  ]);
});

it("keeps every Team line, the folded one too, out of the total", () => {
  const { series: lines, points } = chart();
  expect(dayTotal(points[0], lines)).toBe(100);
  // The two folds are separate lines.
  expect(points[0]).toMatchObject({
    [OTHER_SERIES_KEY]: 5,
    [OTHER_TEAMS_SERIES_KEY]: 30,
    "team:t0": 70,
  });
});

it("says whether Team lines were added", () => {
  expect(chart().overlapping).toBe(true);
  expect(
    withTeamLines({
      departments: { series: [series("rd", 90)], points: [{ rd: 90 }] },
      untagged: [],
      teams: [series("t0", 0)],
      teamPoints: () => [{}],
      isScenario: () => false,
      t: (key) => key,
    }).overlapping,
  ).toBe(false);
});

it("adds Team lines to a multi-day line chart and a hint to its bars", () => {
  expect(teamChartView(true, "line", false)).toEqual({
    mixedLines: true,
    barHint: false,
  });
  expect(teamChartView(true, "bar", false)).toEqual({
    mixedLines: false,
    barHint: true,
  });
  expect(teamChartView(true, "line", true)).toEqual({
    mixedLines: false,
    barHint: false,
  });
  expect(teamChartView(false, "line", false)).toEqual({
    mixedLines: false,
    barHint: false,
  });
});
