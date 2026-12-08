import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  InboxImportAction,
  InboxUnavailableNotice,
} from "@/domains/model-registry/components/InboxImportAction";
import type { InboxEntryPoint } from "@/domains/model-registry/lib/model-registry-inbox";
import { makeNfsRegistry } from "@/domains/model-registry/testing/builders";

// The dialog lists the inbox through react-query; only whether it opens matters.
vi.mock("@/domains/model-registry/components/InboxImportDialog", () => ({
  InboxImportDialog: ({ open }: { open: boolean }) =>
    open ? <div role="dialog" /> : null,
}));

const ACTION = "model_registries.inbox.action";

const renderAction = (entry: InboxEntryPoint) =>
  render(
    <InboxImportAction
      workspace="default"
      registry={makeNfsRegistry()}
      entry={entry}
    />,
  );

describe("InboxImportAction", () => {
  it("is not offered when hidden", () => {
    renderAction({ kind: "hidden" });

    expect(screen.queryByRole("button", { name: ACTION })).toBeNull();
  });

  it.each([
    { kind: "registryUnavailable", opens: false },
    { kind: "inboxUnavailable", opens: false },
    { kind: "available", opens: true },
  ] as const)("$kind -> opens the dialog: $opens", ({ kind, opens }) => {
    renderAction({ kind });

    const button = screen.getByRole("button", { name: ACTION });
    expect(button).toHaveProperty("disabled", !opens);
    fireEvent.click(button);
    expect(screen.queryAllByRole("dialog")).toHaveLength(opens ? 1 : 0);
  });
});

describe("InboxUnavailableNotice", () => {
  it.each([
    { message: "permission denied", shown: "permission denied" },
    {
      message: undefined,
      shown: "model_registries.inbox.unavailable.noMessage",
    },
  ])("shows '$shown'", ({ message, shown }) => {
    render(
      <InboxUnavailableNotice entry={{ kind: "inboxUnavailable", message }} />,
    );

    screen.getByText(shown);
  });
});
