import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InboxImportDialog } from "@/domains/model-registry/components/InboxImportDialog";
import {
  useImportFromRegistryInbox,
  useRegistryInbox,
} from "@/domains/model-registry/hooks/use-registry-inbox";
import type { InboxEntry } from "@/domains/model-registry/lib/model-registries";
import {
  makeInboxEntry,
  makeNfsRegistry,
} from "@/domains/model-registry/testing/builders";
import { RegistryModelError } from "@/foundation/model-reference/registry-models";

vi.mock("@/domains/model-registry/hooks/use-registry-inbox", () => ({
  useRegistryInbox: vi.fn(),
  useImportFromRegistryInbox: vi.fn(),
}));

const mutate = vi.fn();

const importing = (error: unknown = null) =>
  vi.mocked(useImportFromRegistryInbox).mockReturnValue({
    mutate,
    isLoading: false,
    error,
    reset: vi.fn(),
  } as never);

const renderDialog = (entries: InboxEntry[]) => {
  vi.mocked(useRegistryInbox).mockReturnValue({
    data: entries,
    isFetching: false,
    error: null,
    refetch: vi.fn(),
  } as never);
  const dialog = () => (
    <InboxImportDialog
      open
      onOpenChange={() => {}}
      workspace="default"
      registry={makeNfsRegistry()}
    />
  );
  const { rerender } = render(dialog());

  return () => rerender(dialog());
};

const IMPORT = "model_registries.inbox.import";

const rowButton = (name: string) =>
  within(screen.getByRole("row", { name: new RegExp(`^${name}`) })).getByRole(
    "button",
    { name: IMPORT },
  );

beforeEach(() => {
  mutate.mockReset();
  importing();
});

describe("InboxImportDialog", () => {
  it("disables a blocked row and enables an importable one", () => {
    renderDialog([
      makeInboxEntry({
        name: "broken",
        ready: false,
        problems: [{ severity: "error", code: "empty", message: "m" }],
      }),
      makeInboxEntry({ name: "fine" }),
    ]);

    expect(rowButton("broken")).toHaveProperty("disabled", true);
    expect(rowButton("fine")).toHaveProperty("disabled", false);
    screen.getByText("model_registries.problems.empty");
  });

  it("offers an overwrite on already_exists and resends with force", () => {
    const rerender = renderDialog([makeInboxEntry({ name: "Qwen3" })]);
    fireEvent.click(rowButton("Qwen3"));
    fireEvent.click(screen.getByTestId("inbox-import-submit"));

    expect(mutate.mock.calls[0][0]).toMatchObject({
      dir: "Qwen3",
      body: { name: "qwen3" },
    });
    importing(
      new RegistryModelError(409, { reason: "already_exists", message: "x" }),
    );
    rerender();

    fireEvent.click(
      screen.getByRole("button", {
        name: "model_registries.publish.overwrite",
      }),
    );
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "model_registries.publish.overwrite",
      }),
    );

    expect(mutate.mock.calls[1][0].body).toEqual({
      name: "qwen3",
      force: true,
    });
  });

  it("does not send a name the server would refuse", () => {
    renderDialog([makeInboxEntry({ name: "qwen" })]);
    fireEvent.click(rowButton("qwen"));
    fireEvent.change(
      screen.getByLabelText("model_registries.publish.form.name"),
      { target: { value: "qwen 3" } },
    );
    fireEvent.click(screen.getByTestId("inbox-import-submit"));

    expect(mutate).not.toHaveBeenCalled();
    screen.getByText("model_registries.inbox.validation.nameInvalid");
  });
});
