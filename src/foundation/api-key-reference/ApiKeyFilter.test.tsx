import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ApiKeyFilter } from "./ApiKeyFilter";

it("finds a key by its description and picks it by id", () => {
  const onChange = vi.fn();
  render(
    <ApiKeyFilter
      value=""
      onChange={onChange}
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
