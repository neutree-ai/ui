import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";
import { useImportFromRegistryInbox } from "@/domains/model-registry/hooks/use-registry-inbox";
import { makeInboxEntry } from "@/domains/model-registry/testing/builders";

const invalidate = vi.fn();

vi.mock("@refinedev/core", () => ({ useInvalidate: () => invalidate }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/domains/model-registry/lib/model-registries", () => ({
  importFromRegistryInbox: vi.fn(async () => ({
    name: "qwen3",
    version: "v1",
    warnings: [
      { severity: "warning", code: "tokenizer_missing", message: "m" },
    ],
  })),
}));

describe("useImportFromRegistryInbox", () => {
  it("drops the directory, reports the import and refetches the models", async () => {
    const client = new QueryClient();
    const key = ["registry-inbox", "default", "nfs"];
    client.setQueryData(key, [makeInboxEntry()]);
    const refetchModels = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useImportFromRegistryInbox(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });

    await result.current.mutateAsync({
      workspace: "default",
      registry: "nfs",
      dir: "qwen3",
      body: { name: "qwen3" },
    });

    expect(client.getQueryData(key)).toEqual([]);
    expect(toast.success).toHaveBeenCalledWith(
      "model_registries.inbox.success:qwen3:v1",
      { description: "model_registries.inbox.problems.tokenizer_missing" },
    );
    expect(refetchModels).toHaveBeenCalledWith({
      queryKey: ["registry-models", "default", "nfs"],
    });
    expect(invalidate).toHaveBeenCalledWith(
      expect.objectContaining({ resource: "model_registries", id: "nfs" }),
    );
  });
});
