import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SearchFilter, type SearchFilterOption } from "./SearchFilter";

const NAMES = ["qwen3-chat", "qwen3-embed", "deepseek-ocr"];
const OPTIONS = NAMES.map((value) => ({ value }));

function renderFilter(
  value = "",
  options: SearchFilterOption[] = OPTIONS,
  notice?: string,
) {
  const onChange = vi.fn();
  render(
    <SearchFilter
      allowTyped
      data-testid="name-filter"
      label="Endpoint name"
      allLabel="All endpoints"
      searchPlaceholder="Search"
      options={options}
      notice={notice}
      value={value}
      onChange={onChange}
    />,
  );
  return onChange;
}

function openFilter(
  value = "",
  options: SearchFilterOption[] = OPTIONS,
  notice?: string,
) {
  const onChange = renderFilter(value, options, notice);
  fireEvent.click(screen.getByTestId("name-filter"));
  return { onChange, search: screen.getByPlaceholderText("Search") };
}

const namesInList = () =>
  screen.queryAllByRole("option").map((el) => el.textContent);

/** Clicks an option in the popover (the trigger can show the same text). */
const clickOption = (name: string) =>
  fireEvent.click(within(screen.getByRole("listbox")).getByText(name));

describe("SearchFilter", () => {
  it("names the unfiltered state on the closed control", () => {
    renderFilter();

    expect(
      screen.getByRole("combobox", { name: "Endpoint name" }).textContent,
    ).toBe("All endpoints");
  });

  it("lists the known names under the no-filter entry", () => {
    openFilter();

    expect(namesInList()).toEqual(["All endpoints", ...NAMES]);
  });

  it("selects a listed name", () => {
    const { onChange } = openFilter();

    clickOption("deepseek-ocr");

    expect(onChange).toHaveBeenCalledWith("deepseek-ocr");
  });

  it("narrows the list by a case-insensitive substring", () => {
    const { search } = openFilter();

    fireEvent.change(search, { target: { value: "QWEN3" } });

    expect(namesInList()).toEqual(["qwen3-chat", "qwen3-embed", "QWEN3"]);
  });

  it("offers a name that is not listed, after the listed matches", () => {
    const { onChange, search } = openFilter();

    fireEvent.change(search, { target: { value: " removed-endpoint " } });

    expect(namesInList()).toEqual(["removed-endpoint"]);
    clickOption("removed-endpoint");
    expect(onChange).toHaveBeenCalledWith("removed-endpoint");
  });

  it("does not offer a typed name twice when it is already listed", () => {
    const { search } = openFilter();

    fireEvent.change(search, { target: { value: "deepseek-ocr" } });

    expect(namesInList()).toEqual(["deepseek-ocr"]);
  });

  it("keeps a selected name that is no longer listed", () => {
    openFilter("removed-endpoint");

    expect(screen.getByTestId("name-filter").textContent).toBe(
      "removed-endpoint",
    );
    expect(namesInList()).toEqual([
      "All endpoints",
      "removed-endpoint",
      ...NAMES,
    ]);
  });

  it("clears the filter from the no-filter entry", () => {
    const { onChange } = openFilter("qwen3-chat");

    clickOption("All endpoints");

    expect(onChange).toHaveBeenCalledWith("");
  });

  it("clears the filter when the selected name is picked again", () => {
    const { onChange } = openFilter("qwen3-chat");

    clickOption("qwen3-chat");

    expect(onChange).toHaveBeenCalledWith("");
  });

  it("tells apart options that share a name by their tag", () => {
    const { onChange } = openFilter("", [
      { value: "chat", tag: "endpoint" },
      { value: "chat", tag: "external-endpoint" },
    ]);

    expect(namesInList()).toEqual([
      "All endpoints",
      "chatendpoint",
      "chatexternal-endpoint",
    ]);
    fireEvent.click(screen.getByRole("option", { name: /external-endpoint/ }));
    expect(onChange).toHaveBeenCalledWith("chat");
  });

  it("shows the notice under the list", () => {
    openFilter("", OPTIONS, "Only some values are listed.");

    screen.getByText("Only some values are listed.");
  });

  it("matches the search texts of an option that has them", () => {
    const { search } = openFilter("", [
      { value: "id-1", searchTexts: ["Analytics", "Nightly ETL"] },
      { value: "id-2", searchTexts: ["Billing"] },
    ]);

    fireEvent.change(search, { target: { value: "nightly" } });

    screen.getByRole("option", { name: "id-1" });
    expect(screen.queryByRole("option", { name: "id-2" })).toBeNull();
  });

  it("shows an option's own content in the list and on the closed control", () => {
    openFilter("id-1", [
      {
        value: "id-1",
        content: "Analytics, nightly",
        selectedContent: "Analytics",
      },
    ]);

    screen.getByRole("option", { name: "Analytics, nightly" });
    expect(screen.getByTestId("name-filter").textContent).toBe("Analytics");
  });

  it("says when nothing matches instead of offering the typed text", () => {
    render(
      <SearchFilter
        label="Model"
        allLabel="All models"
        searchPlaceholder="Search"
        emptyLabel="No matching models"
        options={OPTIONS}
        value=""
        onChange={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Model" }));
    fireEvent.change(screen.getByPlaceholderText("Search"), {
      target: { value: "llama" },
    });

    screen.getByText("No matching models");
    expect(namesInList()).toEqual([]);
  });

  it("starts from the full list when reopened after a search", () => {
    const { search } = openFilter();
    fireEvent.change(search, { target: { value: "qwen3" } });
    fireEvent.keyDown(search, { key: "Escape" });

    fireEvent.click(screen.getByTestId("name-filter"));

    expect(namesInList()).toEqual(["All endpoints", ...NAMES]);
  });

  it("offers a typed name when there are no suggestions", () => {
    const { onChange, search } = openFilter("", []);

    fireEvent.change(search, { target: { value: "chat" } });
    clickOption("chat");

    expect(onChange).toHaveBeenCalledWith("chat");
  });
});
