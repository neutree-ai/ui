import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useStartUpload } from "@/domains/model-registry/hooks/use-model-upload";
import {
  type StartTaskDeps,
  startTask,
} from "@/domains/model-registry/lib/model-upload-store";
import { makeUploadSession } from "@/domains/model-registry/testing/builders";

const invalidate = vi.fn();

vi.mock(
  "@/domains/model-registry/hooks/use-invalidate-registry-models",
  () => ({
    useInvalidateRegistryModels: () => invalidate,
  }),
);
vi.mock("@/domains/model-registry/lib/model-upload-store", async (actual) => ({
  ...(await actual<
    typeof import("@/domains/model-registry/lib/model-upload-store")
  >()),
  startTask: vi.fn(),
}));

describe("useStartUpload", () => {
  it("refetches the registry's models when the task publishes", () => {
    const target = { workspace: "default", registry: "nfs" };
    const { result } = renderHook(() => useStartUpload());

    result.current(target, makeUploadSession(), [], "qwen");
    const deps = vi.mocked(startTask).mock.calls[0][4] as StartTaskDeps;
    expect(invalidate).not.toHaveBeenCalled();
    deps.onCompleted?.(target);

    expect(invalidate).toHaveBeenCalledWith("default", "nfs");
  });
});
