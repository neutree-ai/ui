import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockOnSearchChange = vi.fn();
const mockUseWorkspaceSearch = vi.fn();

vi.mock("@/foundation/hooks/use-workspace", () => ({
  ALL_WORKSPACES: "_all_",
  useWorkspaceSearch: () => mockUseWorkspaceSearch(),
}));

const SELECT_A_WORKSPACE = "workspaces.placeholders.selectWorkspace";

// The real FormControl needs a FormField context; Slot keeps the one behaviour
// this test depends on — forwarding the popover trigger's props to the button.
vi.mock("@/components/ui/form", async () => {
  const { Slot } = await import("@radix-ui/react-slot");
  return { FormControl: Slot };
});

import WorkspaceField from "./WorkspaceField";

const options = (...names: string[]) =>
  names.map((name) => ({ label: name, value: name }));

const openField = () =>
  fireEvent.click(screen.getByRole("combobox", { hidden: true }));

beforeEach(() => {
  vi.clearAllMocks();
  mockUseWorkspaceSearch.mockReturnValue({
    options: options("ws-alpha", "ws-beta"),
    isLoading: false,
    onSearchChange: mockOnSearchChange,
  });
});

describe("WorkspaceField", () => {
  it("lists the workspaces the query returned", () => {
    render(<WorkspaceField />);
    openField();

    screen.getByRole("option", { name: "ws-alpha" });
    screen.getByRole("option", { name: "ws-beta" });
  });

  it("hands what was typed to the search query instead of filtering locally", () => {
    render(<WorkspaceField />);
    openField();

    fireEvent.change(screen.getByPlaceholderText(SELECT_A_WORKSPACE), {
      target: { value: "132455" },
    });

    expect(mockOnSearchChange).toHaveBeenCalledWith("132455");
  });

  it("drops the search term when the popover closes", () => {
    render(<WorkspaceField />);
    openField();

    fireEvent.change(screen.getByPlaceholderText(SELECT_A_WORKSPACE), {
      target: { value: "132455" },
    });
    // Closing unmounts cmdk's input, so leaving the term set would reopen to a
    // filtered list under a blank search box.
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });

    expect(mockOnSearchChange).toHaveBeenLastCalledWith("");
  });

  it("keeps the selected workspace listed when a search excludes it", () => {
    mockUseWorkspaceSearch.mockReturnValue({
      options: options("ws-alpha"),
      isLoading: false,
      onSearchChange: mockOnSearchChange,
    });

    render(<WorkspaceField value="ws-elsewhere" />);
    openField();

    // Matched as an option, not just as the trigger's label.
    screen.getByRole("option", { name: "ws-elsewhere" });
  });

  it("offers all workspaces first and keeps it as the value when asked", () => {
    render(<WorkspaceField allOption value="_all_" />);
    openField();

    const listed = screen.getAllByRole("option").map((o) => o.textContent);
    expect(listed).toEqual([
      "workspaces.options.allWorkspaces",
      "ws-alpha",
      "ws-beta",
    ]);
  });
});
