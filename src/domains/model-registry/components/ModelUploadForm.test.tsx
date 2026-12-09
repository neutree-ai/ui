import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ModelUploadForm } from "@/domains/model-registry/components/ModelUploadForm";
import { useCreateUpload } from "@/domains/model-registry/hooks/use-model-upload";

vi.mock("@/domains/model-registry/hooks/use-model-upload", () => ({
  useCreateUpload: vi.fn(),
}));

const picked = (relative: string, size: number) => {
  const file = new File(
    [new Uint8Array(size)],
    relative.split("/").pop() ?? "",
  );
  Object.defineProperty(file, "webkitRelativePath", { value: relative });
  return file;
};

describe("ModelUploadForm", () => {
  it("sends the picked directory's manifest under the directory's name", () => {
    const mutate = vi.fn();
    vi.mocked(useCreateUpload).mockReturnValue({
      mutate,
      reset: vi.fn(),
      error: null,
      isLoading: false,
    } as unknown as ReturnType<typeof useCreateUpload>);
    render(
      <ModelUploadForm target={{ workspace: "default", registry: "nfs" }} />,
    );

    fireEvent.change(screen.getByTestId("model-upload-choose-input"), {
      target: {
        files: [
          picked("Qwen3/config.json", 2),
          picked("Qwen3/w.safetensors", 5),
        ],
      },
    });
    fireEvent.click(screen.getByTestId("model-upload-submit"));

    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        root: "Qwen3",
        body: {
          name: "qwen3",
          files: [
            { path: "config.json", size: 2 },
            { path: "w.safetensors", size: 5 },
          ],
        },
      }),
    );
  });
});
