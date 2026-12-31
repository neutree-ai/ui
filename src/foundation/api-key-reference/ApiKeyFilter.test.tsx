import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ApiKeyFilter } from "./ApiKeyFilter";

it("finds a key by its description and picks it by id", () => {
  const onChange = vi.fn();
  render(
    <ApiKeyFilter
      value=""
      onChange={onChange}
      found={{ api_key_ids: ["key-1", "key-2"], api_key_ids_truncated: false }}
      apiKeys={[
        {
          id: "key-1",
          metadata: { name: "analytics", display_name: "Analytics Prod" },
          spec: { description: "Nightly ETL" },
        },
        { id: "key-2", metadata: { name: "plain-key" } },
      ]}
    />,
  );
  fireEvent.click(screen.getByTestId("api-key-filter"));
  fireEvent.change(
    screen.getByPlaceholderText("ai_traces.filters.apiKeySearch"),
    { target: { value: "nightly" } },
  );

  expect(screen.queryByRole("option", { name: /plain-key/ })).toBeNull();
  fireEvent.click(screen.getByRole("option", { name: /Analytics Prod/ }));

  expect(onChange).toHaveBeenCalledWith("key-1");
});

it("says when the found keys are cut and still finds another by name", () => {
  render(
    <ApiKeyFilter
      value=""
      apiKeys={[
        { id: "key-1", metadata: { name: "found-key" } },
        { id: "key-2", metadata: { name: "cut-key" } },
      ]}
      found={{ api_key_ids: ["key-1"], api_key_ids_truncated: true }}
    />,
  );
  fireEvent.click(screen.getByTestId("api-key-filter"));
  screen.getByText("ai_traces.filters.optionsTruncated");
  screen.getByRole("option", { name: "found-key" });
  expect(screen.queryByRole("option", { name: "cut-key" })).toBeNull();

  fireEvent.change(
    screen.getByPlaceholderText("ai_traces.filters.apiKeySearch"),
    { target: { value: "cut-key" } },
  );
  screen.getByRole("option", { name: "cut-key" });
});
