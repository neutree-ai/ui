import { expect, it } from "vitest";
import { withTeamLines } from "./team-lines";
import {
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
    t: (key, options) =>
      `${key.split(".").pop()}:${options?.name ?? options?.n}`,
  });

it("names the type of departments, Teams and scenarios, and folds the smaller Teams", () => {
  expect(chart().series.map((s) => s.name)).toEqual([
    "department:RD",
    "NONE",
    OTHER_SERIES_KEY.toUpperCase(),
    "team:T0",
    "scenario:T1",
    "team:T2",
    "team:T3",
    "team:T4",
    "otherTeams:2",
  ]);
});

it("keeps every Team line, the folded one too, out of the total", () => {
  const { series: lines, points } = chart();
  const total = lines
    .filter((s) => !s.excludeFromTotal)
    .reduce((sum, s) => sum + Number(points[0][s.key]), 0);
  expect(total).toBe(100);
  // The two folds are separate lines.
  expect(points[0]).toMatchObject({
    [OTHER_SERIES_KEY]: 5,
    [OTHER_TEAMS_SERIES_KEY]: 30,
    "team:t0": 70,
  });
});
