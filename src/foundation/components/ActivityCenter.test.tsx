import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ActivityCenter } from "@/foundation/components/ActivityCenter";
import { createActivityStore } from "@/foundation/lib/activity";

vi.mock("@/foundation/components/Link", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

describe("ActivityCenter", () => {
  it("shows the running count and lists tasks with their actions", () => {
    const store = createActivityStore({ onEnded: vi.fn() });
    const cancel = vi.fn();
    render(<ActivityCenter store={store} />);

    screen.getByRole("button", { name: "activity.title" });

    act(() => {
      store.upsert({
        id: "a",
        kind: "test",
        title: "Upload a",
        status: "running",
        progress: 30,
        detail: "10 MB/s",
        href: "/a",
        actions: [{ label: "Cancel", onSelect: cancel, destructive: true }],
      });
      store.upsert({
        id: "b",
        kind: "test",
        title: "Upload b",
        status: "failed",
      });
    });

    fireEvent.click(
      screen.getByRole("button", { name: "activity.runningLabel:1" }),
    );
    const progress = screen.getByRole("region", {
      name: "activity.inProgress",
    });
    const recent = screen.getByRole("region", { name: "activity.recent" });

    expect(progress.textContent).toContain("Upload a");
    expect(progress.textContent).toContain("10 MB/s");
    expect(recent.textContent).toContain("activity.status.failed");
    expect(screen.getByRole("link", { name: "activity.open" })).toHaveProperty(
      "pathname",
      "/a",
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("asks before an action with a confirm and leaves paused tasks out of the count", () => {
    const store = createActivityStore({ onEnded: vi.fn() });
    const cancel = vi.fn();
    render(<ActivityCenter store={store} />);

    act(() => {
      store.upsert({
        id: "a",
        kind: "test",
        title: "Upload a",
        status: "running",
        progress: 30,
      });
      store.upsert({
        id: "b",
        kind: "test",
        title: "Upload b",
        status: "paused",
        progress: 50,
        actions: [
          {
            label: "Cancel",
            onSelect: cancel,
            destructive: true,
            confirm: { title: "Cancel b?", cancelLabel: "Keep" },
          },
        ],
      });
    });

    fireEvent.click(
      screen.getByRole("button", { name: "activity.runningLabel:1" }),
    );
    expect(
      screen.getByRole("region", { name: "activity.inProgress" }).textContent,
    ).toContain("activity.status.paused");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(cancel).not.toHaveBeenCalled();
    screen.getByText("Cancel b?");
    fireEvent.click(screen.getByTestId("activity-confirm"));
    expect(cancel).toHaveBeenCalledOnce();
  });
});
