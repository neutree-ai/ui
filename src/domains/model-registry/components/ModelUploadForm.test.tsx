import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ModelUploadForm } from "@/domains/model-registry/components/ModelUploadForm";
import {
  useCreateUpload,
  useUploadBusy,
} from "@/domains/model-registry/hooks/use-model-upload";
import {
  makeUnfinishedUpload,
  pickedFile,
} from "@/domains/model-registry/testing/builders";

vi.mock("@/domains/model-registry/hooks/use-model-upload", () => ({
  useCreateUpload: vi.fn(),
  useUploadBusy: vi.fn(() => false),
}));

const target = { workspace: "default", registry: "nfs" };
const chooseDirectory = (...files: File[]) =>
  // The picker's input is hidden; nothing user-visible names it.
  fireEvent.change(screen.getByTestId("model-upload-choose-input"), {
    target: { files },
  });
const typeVersion = (value: string) =>
  fireEvent.change(
    screen.getByLabelText("model_registries.publish.form.version"),
    { target: { value } },
  );
const submitButton = () =>
  screen.getByRole("button", { name: "model_registries.upload.submit" });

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
    render(<ModelUploadForm target={target} />);

    chooseDirectory(pickedFile("Qwen3/config.json", 2));
    typeVersion("v1");

    screen.getByText("model_registries.upload.busy:qwen3:v1");
    expect(submitButton()).toHaveProperty("disabled", true);

    typeVersion("v2");
    fireEvent.click(submitButton());

    expect(
      screen.queryByText("model_registries.upload.busy:qwen3:v2"),
    ).toBeNull();
    expect(mutate).toHaveBeenCalledOnce();
    vi.mocked(useUploadBusy).mockReturnValue(false);
  });

  it("refuses a version with an unfinished session until it is continued or discarded", () => {
    const mutate = mockCreate();
    const unfinished = [
      makeUnfinishedUpload({ id: "s1", name: "qwen3", version: "v1" }),
    ];
    const { rerender } = render(
      <ModelUploadForm target={target} unfinished={unfinished} />,
    );

    chooseDirectory(pickedFile("Qwen3/config.json", 2));
    typeVersion("v1");

    screen.getByText("model_registries.upload.unfinished.conflict:qwen3:v1");
    expect(submitButton()).toHaveProperty("disabled", true);

    // Discarded: the server's list no longer has it.
    rerender(<ModelUploadForm target={target} unfinished={[]} />);
    expect(
      screen.queryByText(
        "model_registries.upload.unfinished.conflict:qwen3:v1",
      ),
    ).toBeNull();
    fireEvent.click(submitButton());
    expect(mutate).toHaveBeenCalledOnce();
  });

  it("sends the picked directory's manifest under the directory's name", () => {
    const mutate = mockCreate();
    render(<ModelUploadForm target={target} />);

    chooseDirectory(
      pickedFile("Qwen3/config.json", 2),
      pickedFile("Qwen3/w.safetensors", 5),
    );
    fireEvent.click(submitButton());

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
    render(<ModelUploadForm target={target} />);

    chooseDirectory(
      pickedFile("models/Qwen3/config.json", 2),
      pickedFile("models/Qwen3/model.safetensors", 5),
    );

    screen.getByText("model_registries.problems.config_missing");
    screen.getByText("model_registries.problems.tokenizer_missing");
    fireEvent.click(submitButton());
    expect(mutate).toHaveBeenCalledOnce();
  });
});
