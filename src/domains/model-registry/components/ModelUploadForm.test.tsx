import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ModelUploadForm } from "@/domains/model-registry/components/ModelUploadForm";
import {
  useCreateUpload,
  useUploadBusy,
} from "@/domains/model-registry/hooks/use-model-upload";

vi.mock("@/domains/model-registry/hooks/use-model-upload", () => ({
  useCreateUpload: vi.fn(),
  useUploadBusy: vi.fn(() => false),
}));

const picked = (relative: string, size: number) => {
  const file = new File(
    [new Uint8Array(size)],
    relative.split("/").pop() ?? "",
  );
  Object.defineProperty(file, "webkitRelativePath", { value: relative });
  return file;
};

const mockCreate = () => {
  const mutate = vi.fn();
  vi.mocked(useCreateUpload).mockReturnValue({
    mutate,
    reset: vi.fn(),
    error: null,
    isLoading: false,
  } as unknown as ReturnType<typeof useCreateUpload>);
  return mutate;
};

describe("ModelUploadForm", () => {
  it("refuses a model version that is already uploading", () => {
    const mutate = mockCreate();
    vi.mocked(useUploadBusy).mockImplementation(
      (_t, name, version) => name === "qwen3" && version === "v1",
    );
    render(
      <ModelUploadForm target={{ workspace: "default", registry: "nfs" }} />,
    );

    fireEvent.change(screen.getByTestId("model-upload-choose-input"), {
      target: { files: [picked("Qwen3/config.json", 2)] },
    });
    fireEvent.change(screen.getByTestId("model-upload-version"), {
      target: { value: "v1" },
    });

    screen.getByTestId("model-upload-busy");
    expect(screen.getByTestId("model-upload-submit")).toHaveProperty(
      "disabled",
      true,
    );

    fireEvent.change(screen.getByTestId("model-upload-version"), {
      target: { value: "v2" },
    });
    fireEvent.click(screen.getByTestId("model-upload-submit"));

    expect(screen.queryByTestId("model-upload-busy")).toBeNull();
    expect(mutate).toHaveBeenCalledOnce();
    vi.mocked(useUploadBusy).mockReturnValue(false);
  });

  it("refuses a version with an unfinished session until it is continued or discarded", () => {
    const mutate = mockCreate();
    const unfinished = [
      {
        remembered: { id: "s1", name: "qwen3", version: "v1", root: "Qwen3" },
        session: {
          id: "s1",
          name: "qwen3",
          version: "v1",
          force: false,
          created_at: "",
          phase: "uploading" as const,
          complete: false,
          files: [],
        },
      },
    ];
    const { rerender } = render(
      <ModelUploadForm
        target={{ workspace: "default", registry: "nfs" }}
        unfinished={unfinished}
      />,
    );

    fireEvent.change(screen.getByTestId("model-upload-choose-input"), {
      target: { files: [picked("Qwen3/config.json", 2)] },
    });
    fireEvent.change(screen.getByTestId("model-upload-version"), {
      target: { value: "v1" },
    });

    screen.getByTestId("model-upload-unfinished-conflict");
    expect(screen.getByTestId("model-upload-submit")).toHaveProperty(
      "disabled",
      true,
    );

    // Discarded: the server's list no longer has it.
    rerender(
      <ModelUploadForm
        target={{ workspace: "default", registry: "nfs" }}
        unfinished={[]}
      />,
    );
    expect(screen.queryByTestId("model-upload-unfinished-conflict")).toBeNull();
    fireEvent.click(screen.getByTestId("model-upload-submit"));
    expect(mutate).toHaveBeenCalledOnce();
  });

  it("sends the picked directory's manifest under the directory's name", () => {
    const mutate = mockCreate();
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
      expect.anything(),
    );
  });

  it("lists structure warnings before upload without blocking it", () => {
    const mutate = mockCreate();
    render(
      <ModelUploadForm target={{ workspace: "default", registry: "nfs" }} />,
    );

    fireEvent.change(screen.getByTestId("model-upload-choose-input"), {
      target: {
        files: [
          picked("models/Qwen3/config.json", 2),
          picked("models/Qwen3/model.safetensors", 5),
        ],
      },
    });

    screen.getByText("model_registries.problems.config_missing");
    screen.getByText("model_registries.problems.tokenizer_missing");
    fireEvent.click(screen.getByTestId("model-upload-submit"));
    expect(mutate).toHaveBeenCalledOnce();
  });
});
