import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { makeDataset } from "../testing/builders";
import type { DatasetRequest } from "../types";

const custom = vi.hoisted(() => vi.fn());
vi.mock("@refinedev/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@refinedev/core")>()),
  useCustom: custom,
}));
vi.mock("@/foundation/scene/ShowPage", () => ({
  ShowPage: { Row: () => null },
}));

import { DatasetRequests } from "./DatasetRequests";

const item = (index: number, timestamp_ms: number | null): DatasetRequest => ({
  index,
  timestamp_ms,
  input_tokens: 10,
  output_tokens: 20,
  shared_prefix_tokens: null,
  text_preview: `preview ${index}`,
});

/** Answers the page route with `items` and a single route with full text. */
const serve = (items: DatasetRequest[], total = items.length) =>
  custom.mockImplementation(({ url, queryOptions }) => {
    const single = /requests\/(\d+)$/.exec(url);
    if (single)
      return {
        data: { data: { ...item(+single[1], null), text: "full text" } },
      };
    if (queryOptions.enabled === false) return {};
    return { data: { data: { total, items } }, isLoading: false };
  });

beforeEach(() => {
  custom.mockReset();
});

it("opens a request's complete text from its row", () => {
  serve([item(0, null)]);
  render(<DatasetRequests dataset={makeDataset()} />);

  fireEvent.click(
    screen.getByRole("button", { name: "datasets.requests.open:1" }),
  );

  within(screen.getByRole("dialog")).getByText("full text");
});

it.each([
  { sent: 5, columns: 1 },
  { sent: null, columns: 0 },
])("shows $columns send time columns for $sent", ({ sent, columns }) => {
  serve([item(0, sent)]);
  render(<DatasetRequests dataset={makeDataset()} />);
  expect(screen.queryAllByText("datasets.requests.sendTime")).toHaveLength(
    columns,
  );
});

it("asks for the next page by offset", () => {
  serve([item(0, null)], 45);
  render(<DatasetRequests dataset={makeDataset()} />);

  fireEvent.click(screen.getByRole("button", { name: /next/i }));

  expect(custom.mock.calls.map(([options]) => options.url)).toContain(
    "/datasets/default/morning/requests?offset=20&limit=20",
  );
});

it("says so when the requests may not be read", () => {
  custom.mockReturnValue({ error: { statusCode: 403 }, isLoading: false });
  render(<DatasetRequests dataset={makeDataset()} />);
  screen.getByText("datasets.requests.forbidden");
});
