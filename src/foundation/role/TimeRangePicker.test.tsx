import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { minuteWindow } from "@/foundation/role/time-window";
import { TimeRangePicker } from "./TimeRangePicker";

const day = { start: "2026-12-11", end: "2026-12-11" };

function openPicker() {
  const onChange = vi.fn();
  render(<TimeRangePicker value={minuteWindow(day)} onChange={onChange} />);
  fireEvent.click(screen.getByRole("button", { name: /Dec 11/ }));
  return onChange;
}

const applyButton = () =>
  screen.getByRole("button", { name: "common.timeRange.apply" });

describe("TimeRangePicker", () => {
  it("commits a quick pick with its preset", () => {
    const onChange = openPicker();

    fireEvent.click(
      screen.getByRole("button", {
        name: "common.timeRange.lastMinutes:15",
      }),
    );

    expect(onChange.mock.lastCall?.[0].preset).toEqual({ minutes: 15 });
  });

  it("narrows the picked days to the applied times", () => {
    const onChange = openPicker();

    fireEvent.change(screen.getByLabelText("common.timeRange.startTime"), {
      target: { value: "10:15" },
    });
    fireEvent.change(screen.getByLabelText("common.timeRange.endTime"), {
      target: { value: "10:30" },
    });
    fireEvent.click(applyButton());

    expect(onChange).toHaveBeenCalledWith(minuteWindow(day, "10:15", "10:30"));
  });

  it("holds Apply until a second calendar click commits whole days", () => {
    const onChange = openPicker();

    fireEvent.click(screen.getByRole("button", { name: /December 3rd/ }));
    expect(applyButton()).toHaveProperty("disabled", true);
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /December 5th/ }));
    expect(onChange).toHaveBeenCalledWith(
      minuteWindow({ start: "2026-12-03", end: "2026-12-05" }),
    );
  });

  it("does not submit the form it sits in", () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <TimeRangePicker value={minuteWindow(day)} onChange={vi.fn()} />
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Dec 11/ }));
    fireEvent.click(applyButton());
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
