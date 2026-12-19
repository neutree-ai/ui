import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { DatePicker } from "./DatePicker";

it("shows the chosen day and applies a shortcut from the calendar popover", () => {
  const onChange = vi.fn();
  function Host() {
    const [value, setValue] = useState("2026-12-16");
    return (
      <DatePicker
        id="date"
        value={value}
        placeholder="Pick a date"
        shortcuts={[{ label: "Today", value: "2026-12-15" }]}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
    );
  }

  render(<Host />);
  fireEvent.click(screen.getByRole("button", { name: "2026-12-16" }));
  fireEvent.click(screen.getByRole("button", { name: "Today" }));

  expect(onChange).toHaveBeenCalledWith("2026-12-15");
  screen.getByRole("button", { name: "2026-12-15" });
});
