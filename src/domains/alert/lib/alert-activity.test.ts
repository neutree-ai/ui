import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { activeAlertsFeed } from "@/domains/alert/lib/alert-activity";
import { makeAlert } from "@/domains/alert/testing/builders";

const t = ((key: string, options?: Record<string, unknown>) =>
  options && "count" in options ? `${key}:${options.count}` : key) as TFunction;

describe("activeAlertsFeed", () => {
  it("links each alert to its drawer and the rest to the list", () => {
    const feed = activeAlertsFeed(
      [makeAlert({ id: 7, workspace: null })],
      9,
      "/team-a/alerts",
      t,
      Date.parse("2026-12-14T02:00:00Z"),
    );

    expect(feed.total).toBe(9);
    expect(feed.label).toBe("alerts.activeCount:9");
    expect(
      feed.items.map(({ id, href, detail }) => ({ id, href, detail })),
    ).toEqual([
      {
        id: "7",
        href: "/team-a/alerts?alert=7",
        detail: "alerts.values.global · alerts.duration.hours",
      },
    ]);
    expect(feed.more).toEqual({
      label: "alerts.viewAll",
      href: "/team-a/alerts",
    });
  });
});
