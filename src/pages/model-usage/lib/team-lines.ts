import {
  foldRemainder,
  isOtherSeries,
  OTHER_SERIES_KEY,
  OTHER_TEAMS_SERIES_KEY,
  type UsageSeries,
} from "@/pages/model-usage/lib/usage-series";

/** Teams and scenarios with a line of their own before the rest fold. */
const TEAM_TOP_K = 5;

type Translate = (key: string, options?: Record<string, unknown>) => string;
type Point = Record<string, number | string>;
type Chart = { series: UsageSeries[]; points: Point[] };

/**
 * The platform's line chart: its departments, then its Teams and scenarios.
 * They count the same usage twice, so the Teams stay out of the total.
 */
export function withTeamLines({
  departments,
  untagged,
  teams,
  teamPoints,
  isScenario,
  t,
}: {
  departments: Chart;
  /** Series beside the departments that are no department themselves. */
  untagged: readonly string[];
  /** Every Team and scenario, biggest first. */
  teams: readonly UsageSeries[];
  /** The daily points of the folded Teams, over the departments' days. */
  teamPoints: (series: UsageSeries[]) => Point[];
  isScenario: (key: string) => boolean;
  t: Translate;
}): Chart {
  const folded = foldRemainder(
    teams.filter((team) => team.total > 0),
    TEAM_TOP_K,
    (n) => t("model_usage.trend.otherTeams", { n }),
  );
  const chartKey = (key: string) =>
    key === OTHER_SERIES_KEY ? OTHER_TEAMS_SERIES_KEY : `team:${key}`;
  const points = teamPoints(folded);
  return {
    series: [
      ...departments.series.map((s) =>
        isOtherSeries(s.key) || untagged.includes(s.key)
          ? s
          : {
              ...s,
              name: t("model_usage.trend.seriesName.department", {
                name: s.name,
              }),
            },
      ),
      ...folded.map((s) => ({
        ...s,
        key: chartKey(s.key),
        name:
          s.key === OTHER_SERIES_KEY
            ? s.name
            : t(
                isScenario(s.key)
                  ? "model_usage.trend.seriesName.scenario"
                  : "model_usage.trend.seriesName.team",
                { name: s.name },
              ),
        excludeFromTotal: true,
      })),
    ],
    // Both cover the same days, so the points line up by index.
    points: departments.points.map((point, i) => ({
      ...point,
      ...Object.fromEntries(
        folded.map((s) => [chartKey(s.key), points[i][s.key]]),
      ),
    })),
  };
}
