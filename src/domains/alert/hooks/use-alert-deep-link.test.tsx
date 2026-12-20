import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeAlert } from "@/domains/alert/testing/builders";

const useOne = vi.hoisted(() => vi.fn());
vi.mock("@refinedev/core", () => ({ useOne }));

import { useAlertDeepLink } from "./use-alert-deep-link";

const stored = makeAlert({ id: 42, state: "resolved" });

const renderAt = (url: string) =>
  renderHook(
    () => ({ link: useAlertDeepLink(), search: useLocation().search }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
      ),
    },
  );

const fetchEnabled = () => useOne.mock.lastCall?.[0].queryOptions.enabled;

beforeEach(() => {
  useOne.mockReset();
  useOne.mockImplementation(({ id }: { id?: number }) => ({
    data: id === 42 ? { data: stored } : undefined,
  }));
});

describe("useAlertDeepLink", () => {
  it("fetches the alert of ?alert= by id", () => {
    const { result } = renderAt("/team-a/alerts?state=active&alert=42");

    expect(useOne.mock.lastCall?.[0]).toMatchObject({
      resource: "alerts",
      id: 42,
    });
    expect(result.current.link.alert).toBe(stored);
  });

  it.each([
    { url: "/team-a/alerts?alert=4x", fetch: false },
    { url: "/team-a/alerts?alert=7", fetch: true },
  ])("opens nothing for $url", ({ url, fetch }) => {
    const { result } = renderAt(url);

    expect(result.current.link.alert).toBeNull();
    expect(fetchEnabled()).toBe(fetch);
  });

  it("shows a clicked row at once without fetching it, and closing clears the link", () => {
    const { result } = renderAt("/team-a/alerts?state=stale");
    const row = makeAlert({ id: 9 });

    act(() => result.current.link.open(row));

    expect(result.current.search).toBe("?state=stale&alert=9");
    expect(result.current.link.alert).toBe(row);
    expect(fetchEnabled()).toBe(false);

    act(() => result.current.link.close());

    expect(result.current.search).toBe("?state=stale");
    expect(result.current.link.alert).toBeNull();
  });
});
