import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";
import { InboxImportDialog } from "@/domains/model-registry/components/InboxImportDialog";
import type { ModelRegistry } from "@/domains/model-registry/types";

vi.mock("@refinedev/core", () => ({ useInvalidate: () => vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/domains/model-registry/lib/model-registries", () => ({
  fetchRegistryInbox: vi.fn(async () => [
    {
      name: "qwen",
      size_bytes: 1,
      file_count: 1,
      format: "gguf",
      ready: true,
      claimable: true,
      problems: [],
    },
  ]),
  importFromRegistryInbox: vi.fn(async () => ({
    name: "qwen",
    version: "v1",
  })),
}));

const registry = {
  metadata: { name: "nfs", workspace: "default" },
  spec: { type: "bentoml", url: "nfs://h:/srv" },
  status: { phase: "Connected" },
} as unknown as ModelRegistry;

describe("useImportFromRegistryInbox", () => {
  it("still reports the import when the success drops the row and its panel", async () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <InboxImportDialog
          open
          onOpenChange={() => {}}
          workspace="default"
          registry={registry}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByTestId("inbox-import-qwen"));
    fireEvent.click(screen.getByTestId("inbox-import-submit"));

    await waitFor(() =>
      expect(screen.queryByTestId("inbox-row-qwen")).toBeNull(),
    );
    expect(toast.success).toHaveBeenCalledWith(
      "model_registries.inbox.success:qwen:v1",
      undefined,
    );
  });
});
