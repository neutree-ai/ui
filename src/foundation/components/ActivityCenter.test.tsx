import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ActivityCenter } from "@/foundation/components/ActivityCenter";
import { createActivityStore } from "@/foundation/lib/activity";

vi.mock("@/foundation/components/Link", async () => {
  const { forwardRef } = await import("react");
  return {
    Link: forwardRef<
      HTMLAnchorElement,
      { href: string; children: React.ReactNode }
    >(({ href, children }, ref) => (
      <a ref={ref} href={href}>
        {children}
      </a>
    )),
  };
});

describe("ActivityCenter", () => {
  it("shows the running count and lists tasks with their actions", () => {
    const store = createActivityStore({ onEnded: vi.fn() });
    const cancel = vi.fn();
    render(<ActivityCenter store={store} />);

    screen.getByRole("button", { name: "activity.title" });

    act(() => {
      store.upsert({
        id: "a",
        title: "Upload a",
        status: "running",
        progress: 30,
        detail: "10 MB/s",
        href: "/a",
        actions: [{ label: "Cancel", onSelect: cancel, destructive: true }],
      });
      store.upsert({
        id: "b",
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
        title: "Upload a",
        status: "running",
        progress: 30,
      });
      store.upsert({
        id: "b",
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

  const ringValue = (button: HTMLElement) => {
    const arcs = button.querySelectorAll("circle");
    const arc = arcs[1];
    if (!arc) return null;
    const length = Number(arc.getAttribute("stroke-dasharray"));
    const offset = Number(arc.getAttribute("stroke-dashoffset"));
    return Math.round(100 * (1 - offset / length));
  };

  it("shows the running count while any task runs", () => {
    const store = createActivityStore({ onEnded: vi.fn() });
    render(<ActivityCenter store={store} />);
    act(() => {
      store.upsert({
        id: "a",
        title: "a",
        status: "running",
        progress: 20,
      });
    });
    const pill = screen.getByRole("button", {
      name: "activity.runningLabel:1",
    });
    expect(pill.textContent).toBe("activity.running:1");
    expect(ringValue(pill)).toBe(20);
  });

  it("shows the paused count when every task is paused", () => {
    const store = createActivityStore({ onEnded: vi.fn() });
    render(<ActivityCenter store={store} />);
    act(() => {
      for (const id of ["a", "b"]) {
        store.upsert({
          id,
          title: id,
          status: "paused",
          progress: 50,
        });
      }
    });
    const pill = screen.getByRole("button", {
      name: "activity.pausedLabel:2",
    });
    expect(pill.textContent).toBe("activity.paused:2");
    screen.getByTestId("activity-paused");

    fireEvent.click(pill);
    expect(
      screen.getByRole("region", { name: "activity.inProgress" }).textContent,
    ).toContain("activity.status.paused");
  });

  it("counts paused tasks in the ring but not in the running count", () => {
    const store = createActivityStore({ onEnded: vi.fn() });
    render(<ActivityCenter store={store} />);
    act(() => {
      store.upsert({
        id: "a",
        title: "a",
        status: "running",
        progress: 20,
        weight: 1,
      });
      store.upsert({
        id: "b",
        title: "b",
        status: "paused",
        progress: 80,
        weight: 3,
      });
    });
    const pill = screen.getByRole("button", {
      name: "activity.runningLabel:1",
    });
    expect(pill.textContent).toBe("activity.running:1");
    expect(ringValue(pill)).toBe(65);
  });

  it("lists items that need action first and marks the idle icon", () => {
    const store = createActivityStore({ onEnded: vi.fn() });
    render(<ActivityCenter store={store} />);
    act(() => {
      store.upsert({
        id: "n",
        title: "qwen:v1",
        status: "attention",
        detail: "Registry: nfs",
        href: "/nfs",
      });
      store.upsert({ id: "r", title: "r", status: "succeeded" });
      store.setOpen(false);
    });

    screen.getByTestId("activity-needs-action");
    const trigger = screen.getByRole("button", {
      name: "activity.needsActionLabel:1",
    });

    act(() => {
      store.upsert({ id: "p", title: "p", status: "paused" });
    });
    // The pill takes over while anything is in progress.
    expect(screen.queryByTestId("activity-needs-action")).toBeNull();

    fireEvent.click(trigger);
    const groups = screen
      .getAllByRole("region")
      .map((g) => g.getAttribute("aria-label"));
    expect(groups).toEqual([
      "activity.needsAction",
      "activity.inProgress",
      "activity.recent",
    ]);
    const needs = screen.getByRole("region", { name: "activity.needsAction" });
    expect(needs.textContent).toContain("qwen:v1");
    expect(needs.textContent).toContain("Registry: nfs");
    expect(needs.textContent).not.toContain("activity.status");
  });

  it("shows a failure's dot over the needs-action dot", () => {
    const store = createActivityStore({ onEnded: vi.fn() });
    render(<ActivityCenter store={store} />);
    act(() => {
      store.upsert({ id: "n", title: "n", status: "attention" });
      store.upsert({ id: "f", title: "f", status: "failed" });
    });

    screen.getByTestId("activity-unseen");
    expect(screen.queryByTestId("activity-needs-action")).toBeNull();
  });

  it("lists a feed first and shows its count beside the progress pill", () => {
    const store = createActivityStore({ onEnded: vi.fn() });
    render(<ActivityCenter store={store} />);
    act(() => {
      store.upsert({ id: "n", title: "n", status: "attention" });
      store.upsert({ id: "a", title: "a", status: "running" });
      store.setFeed("alerts", {
        title: "Active alerts",
        total: 120,
        label: "120 active alerts",
        items: [
          { id: "1", title: "Endpoint down", href: "/ws/alerts?alert=1" },
        ],
        more: { label: "View all", href: "/ws/alerts" },
      });
    });

    expect(screen.getByTestId("activity-count").textContent).toBe("99+");
    expect(screen.queryByTestId("activity-needs-action")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", {
        name: "activity.runningLabel:1, 120 active alerts",
      }),
    );
    expect(screen.getAllByRole("region")[0].getAttribute("aria-label")).toBe(
      "Active alerts",
    );
    expect(
      screen.getByRole("link", { name: "Endpoint down" }).getAttribute("href"),
    ).toBe("/ws/alerts?alert=1");
    screen.getByRole("link", { name: "View all" });
  });

  it("shows one mark: a feed's count replaces the dot", () => {
    const store = createActivityStore({ onEnded: vi.fn() });
    render(<ActivityCenter store={store} />);
    act(() => {
      store.upsert({ id: "f", title: "f", status: "failed" });
      store.setFeed("alerts", { title: "A", total: 2, label: "", items: [] });
    });

    expect(screen.getByTestId("activity-count").textContent).toBe("2");
    expect(screen.queryByTestId("activity-unseen")).toBeNull();
  });
});
