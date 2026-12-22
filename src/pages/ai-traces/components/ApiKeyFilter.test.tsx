import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ApiKeySearchCandidate } from "@/domains/api-key/lib/api-key-search";
import { ApiKeyFilter } from "./ApiKeyFilter";

const options: ApiKeySearchCandidate[] = [
  {
    id: "key-analytics",
    metadata: { name: "analytics-pipeline", display_name: "Analytics Prod" },
    spec: { description: "TOS 使用" },
  },
  {
    id: "key-plain",
    metadata: { name: "plain-key" },
  },
];

const renderFilter = (value = "", onChange = vi.fn()) => {
  render(
    <TooltipProvider>
      <ApiKeyFilter value={value} onChange={onChange} options={options} />
    </TooltipProvider>,
  );
  return { onChange };
};

describe("ApiKeyFilter", () => {
  it("shows all keys option when search is empty and selects a key", () => {
    const { onChange } = renderFilter();
    const trigger = screen.getByTestId("api-key-filter");
    expect(trigger.textContent).toBe("ai_traces.filters.allApiKeys");

    fireEvent.click(trigger);
    expect(screen.getAllByRole("option")).toHaveLength(3);
    fireEvent.click(screen.getByRole("option", { name: /Analytics Prod/ }));

    expect(onChange).toHaveBeenCalledWith("key-analytics");
  });

  it("filters locally by display name, technical name, description, or id and hides all-keys while searching", () => {
    renderFilter();
    fireEvent.click(screen.getByTestId("api-key-filter"));

    const input = screen.getByPlaceholderText("ai_traces.filters.apiKeySearch");
    fireEvent.change(input, { target: { value: "tos 使用" } });

    const items = screen.getAllByRole("option");
    expect(items).toHaveLength(1);
    expect(items[0].textContent).toContain("Analytics Prod");
    expect(
      screen.queryByRole("option", { name: "ai_traces.filters.allApiKeys" }),
    ).toBeNull();
  });

  it("shows empty state and does not submit unmatched free text", () => {
    const { onChange } = renderFilter();
    fireEvent.click(screen.getByTestId("api-key-filter"));

    const input = screen.getByPlaceholderText("ai_traces.filters.apiKeySearch");
    fireEvent.change(input, { target: { value: "does-not-exist" } });

    screen.getByText("ai_traces.filters.apiKeyEmpty");
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("renders only the inline label in the trigger and toggles off when clicking the selected option", () => {
    const { onChange } = renderFilter("key-analytics");
    const trigger = screen.getByTestId("api-key-filter");
    expect(trigger.textContent).toContain("Analytics Prod");
    expect(trigger.textContent).not.toContain("TOS 使用");

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("option", { name: /Analytics Prod/ }));
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("keeps an unlisted selected key visible in the trigger and top of list so it can be cleared", () => {
    const { onChange } = renderFilter("deleted-key-uuid");
    const trigger = screen.getByTestId("api-key-filter");
    expect(trigger.textContent).toContain("deleted-key-uuid");

    fireEvent.click(trigger);
    const items = screen.getAllByRole("option");
    expect(items[1].textContent).toContain("deleted-key-uuid");

    fireEvent.click(items[1]);
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("clears the search query when closed", () => {
    renderFilter();
    const trigger = screen.getByTestId("api-key-filter");
    fireEvent.click(trigger);
    fireEvent.change(
      screen.getByPlaceholderText("ai_traces.filters.apiKeySearch"),
      { target: { value: "plain" } },
    );
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });

    fireEvent.click(trigger);
    expect(
      (
        screen.getByPlaceholderText(
          "ai_traces.filters.apiKeySearch",
        ) as HTMLInputElement
      ).value,
    ).toBe("");
  });
});
