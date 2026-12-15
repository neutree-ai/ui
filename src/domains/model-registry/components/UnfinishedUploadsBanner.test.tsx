import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UnfinishedUploadsBanner } from "@/domains/model-registry/components/UnfinishedUploadsBanner";
import {
  useDiscardUpload,
  useUnfinishedUploads,
  useUploadTaskStates,
} from "@/domains/model-registry/hooks/use-model-upload";
import type { UploadSession } from "@/domains/model-registry/lib/model-uploads";

vi.mock("@/domains/model-registry/hooks/use-model-upload", () => ({
  continueUpload: vi.fn(),
  useDiscardUpload: vi.fn(),
  useUnfinishedUploads: vi.fn(),
  useUploadBusy: vi.fn(() => false),
  useUploadTasks: vi.fn(() => []),
  useUploadTaskStates: vi.fn(() => []),
}));

const unfinished = (id: string, version: string) => ({
  remembered: { id, name: "qwen", version, root: "Qwen" },
  session: {
    id,
    name: "qwen",
    version,
    force: false,
    created_at: "",
    phase: "uploading",
    complete: false,
    files: [{ index: 0, path: "a", size: 10, offset: 4, complete: false }],
  } as UploadSession,
});

const renderBanner = () =>
  render(
    <UnfinishedUploadsBanner
      workspace="default"
      registry="nfs"
      entry={{ kind: "available" }}
      onStarted={vi.fn()}
    />,
  );

describe("UnfinishedUploadsBanner", () => {
  it("lists unfinished sessions no task holds and asks before discarding one", () => {
    const mutate = vi.fn();
    vi.mocked(useDiscardUpload).mockReturnValue({
      mutate,
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof useDiscardUpload>);
    vi.mocked(useUnfinishedUploads).mockReturnValue({
      data: [unfinished("s1", "v1"), unfinished("s2", "v2")],
    } as unknown as ReturnType<typeof useUnfinishedUploads>);
    vi.mocked(useUploadTaskStates).mockReturnValue([
      { id: "s2" } as ReturnType<typeof useUploadTaskStates>[number],
    ]);

    renderBanner();

    screen.getByTestId("model-upload-unfinished-s1");
    expect(screen.queryByTestId("model-upload-unfinished-s2")).toBeNull();

    fireEvent.click(screen.getByTestId("model-upload-discard-s1"));
    expect(mutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("model-upload-discard-confirm-s1"));
    expect(mutate).toHaveBeenCalledWith({
      target: { workspace: "default", registry: "nfs" },
      id: "s1",
    });
  });

  it("shows nothing when every unfinished session is held by a task", () => {
    vi.mocked(useUnfinishedUploads).mockReturnValue({
      data: [unfinished("s2", "v2")],
    } as unknown as ReturnType<typeof useUnfinishedUploads>);
    vi.mocked(useUploadTaskStates).mockReturnValue([
      { id: "s2" } as ReturnType<typeof useUploadTaskStates>[number],
    ]);

    renderBanner();

    expect(screen.queryByTestId("model-upload-unfinished-banner")).toBeNull();
  });
});
