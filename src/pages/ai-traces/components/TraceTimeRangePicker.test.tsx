import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { minuteWindow } from "@/domains/ai-traces/lib/time-window";
import { TraceTimeRangePicker } from "./TraceTimeRangePicker";

const day = { start: "2026-12-11", end: "2026-12-11" };

function openPicker() {
  const onChange = vi.fn();
  render(
    <TraceTimeRangePicker value={minuteWindow(day)} onChange={onChange} />,
  );
  fireEvent.click(screen.getAllByRole("button")[0]);
  return onChange;
}

describe("TraceTimeRangePicker", () => {
  it("offers minute and day quick picks", () => {
    const onChange = openPicker();

    for (const label of [
      "ai_traces.timeRange.lastMinutes:15",
      "ai_traces.timeRange.lastHours:1",
      "ai_traces.timeRange.lastHours:6",
      "ai_traces.timeRange.lastHours:24",
      "common.dateRange.lastDays:7",
      "common.dateRange.lastDays:30",
    ]) {
      screen.getByText(label);
    }

    fireEvent.click(screen.getByText("ai_traces.timeRange.lastMinutes:15"));
    expect(onChange.mock.lastCall?.[0].preset).toEqual({ minutes: 15 });
  });

  it("narrows the picked days to the applied times", () => {
    const onChange = openPicker();

    fireEvent.change(screen.getByLabelText("ai_traces.timeRange.startTime"), {
      target: { value: "10:15" },
    });
    fireEvent.change(screen.getByLabelText("ai_traces.timeRange.endTime"), {
      target: { value: "10:30" },
    });
    fireEvent.click(screen.getByText("ai_traces.timeRange.apply"));

    expect(onChange).toHaveBeenCalledWith(minuteWindow(day, "10:15", "10:30"));
  });
});
