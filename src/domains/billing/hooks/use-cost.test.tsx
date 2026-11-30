import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import {
  makeCostDetailRow,
  makeCostTotals,
} from "@/domains/billing/testing/billing-builders";
import { useCostDetail } from "./use-cost";

const custom = vi.hoisted(() => vi.fn());

vi.mock("@refinedev/core", () => ({
  useDataProvider: () => () => ({ custom }),
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    {children}
  </QueryClientProvider>
);

it("appends the next page by its cursor and keeps the first page's total", async () => {
  const total = makeCostTotals({ ledger_rows: 3 });
  custom.mockImplementation(async ({ url }: { url: string }) => ({
    data: url.includes("cursor=c1")
      ? { rows: [makeCostDetailRow({ date: "2026-11-03" })] }
      : {
          total,
          next_cursor: "c1",
          rows: [
            makeCostDetailRow({ date: "2026-11-01" }),
            makeCostDetailRow({ date: "2026-11-02" }),
          ],
        },
  }));
  const query = { from: "2026-11-01", to: "2026-11-30" };
  const { result } = renderHook(() => useCostDetail(query), { wrapper });
  await waitFor(() => expect(result.current.rows).toHaveLength(2));
  expect(result.current.hasNextPage).toBe(true);

  await act(() => result.current.fetchNextPage());

  await waitFor(() => expect(result.current.rows).toHaveLength(3));
  expect(result.current.rows.map((r) => r.date)).toEqual([
    "2026-11-01",
    "2026-11-02",
    "2026-11-03",
  ]);
  expect(result.current.total).toEqual(total);
  expect(result.current.hasNextPage).toBe(false);
  expect(custom.mock.calls.map(([call]) => call.url)).toEqual([
    "/billing/cost/detail?from=2026-11-01&to=2026-11-30&limit=100",
    "/billing/cost/detail?from=2026-11-01&to=2026-11-30&limit=100&cursor=c1",
  ]);
});
