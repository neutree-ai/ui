import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InboxImportDialog } from "@/domains/model-registry/components/InboxImportDialog";
import {
  useImportFromRegistryInbox,
  useRegistryInbox,
} from "@/domains/model-registry/hooks/use-registry-inbox";
import type { InboxEntry } from "@/domains/model-registry/lib/model-registries";
import type { ModelRegistry } from "@/domains/model-registry/types";
import { RegistryModelError } from "@/foundation/model-reference/registry-models";

vi.mock("@/domains/model-registry/hooks/use-registry-inbox", () => ({
  useRegistryInbox: vi.fn(),
  useImportFromRegistryInbox: vi.fn(),
}));

const mutate = vi.fn();
let importError: unknown = null;

const entry = (name: string, overrides: Partial<InboxEntry> = {}) => ({
  name,
  size_bytes: 1024,
  file_count: 3,
  format: "gguf",
  ready: true,
  claimable: true,
  problems: [],
  ...overrides,
});

const registry = {
  metadata: { name: "nfs", workspace: "default" },
  spec: { type: "bentoml", url: "nfs://h:/srv" },
  status: { phase: "Connected" },
} as unknown as ModelRegistry;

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
      registry={registry}
    />
  );
  const { rerender } = render(dialog());

  return () => rerender(dialog());
};

beforeEach(() => {
  mutate.mockReset();
  importError = null;
  vi.mocked(useImportFromRegistryInbox).mockImplementation(
    () =>
      ({
        mutate,
        isLoading: false,
        error: importError,
        reset: vi.fn(),
      }) as never,
  );
});

describe("InboxImportDialog", () => {
  it("shows the copy guide and blocks a directory the server cannot move", () => {
    renderDialog([entry("locked", { claimable: false })]);

    screen.getByText("model_registries.inbox.copyGuide");
    expect(
      (screen.getByTestId("inbox-import-locked") as HTMLButtonElement).disabled,
    ).toBe(true);
    screen.getByText("model_registries.inbox.status.unclaimable");
  });

  it("disables import for an error row and allows a warning-only row", () => {
    renderDialog([
      entry("broken", {
        ready: false,
        problems: [{ severity: "error", code: "empty", message: "m" }],
      }),
      entry("partial", {
        problems: [{ severity: "warning", code: "temp_files", message: "m" }],
      }),
    ]);

    expect(
      (screen.getByTestId("inbox-import-broken") as HTMLButtonElement).disabled,
    ).toBe(true);
    screen.getByText("model_registries.inbox.problems.empty");
    expect(
      (screen.getByTestId("inbox-import-partial") as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    screen.getByText("model_registries.inbox.status.tempFiles");
  });

  it("offers an overwrite on already_exists and resends with force", () => {
    const rerender = renderDialog([entry("Qwen3")]);
    fireEvent.click(screen.getByTestId("inbox-import-Qwen3"));
    fireEvent.click(screen.getByTestId("inbox-import-submit"));

    expect(mutate.mock.calls[0][0]).toMatchObject({
      dir: "Qwen3",
      body: { name: "qwen3" },
    });
    importError = new RegistryModelError(409, {
      reason: "already_exists",
      message: "x",
    });
    rerender();

    fireEvent.click(screen.getByTestId("inbox-overwrite"));
    fireEvent.click(screen.getByTestId("inbox-overwrite-confirm"));

    expect(mutate.mock.calls[1][0].body).toEqual({
      name: "qwen3",
      force: true,
    });
  });

  it("does not send a name the server would refuse", () => {
    renderDialog([entry("qwen")]);
    fireEvent.click(screen.getByTestId("inbox-import-qwen"));
    fireEvent.change(screen.getByTestId("inbox-import-name"), {
      target: { value: "qwen 3" },
    });
    fireEvent.click(screen.getByTestId("inbox-import-submit"));

    expect(mutate).not.toHaveBeenCalled();
    screen.getByText("model_registries.inbox.validation.nameInvalid");
  });
});
