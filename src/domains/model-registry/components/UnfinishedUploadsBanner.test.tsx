import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UnfinishedUploadsBanner } from "@/domains/model-registry/components/UnfinishedUploadsBanner";
import {
  useDiscardUpload,
  useUnfinishedUploads,
} from "@/domains/model-registry/hooks/use-model-upload";
import { makeUnfinishedUpload } from "@/domains/model-registry/testing/builders";

vi.mock("@/domains/model-registry/hooks/use-model-upload", () => ({
  useStartUpload: vi.fn(() => vi.fn()),
  useDiscardUpload: vi.fn(),
  useUnfinishedUploads: vi.fn(),
  useUploadBusy: vi.fn(() => false),
}));

const DISCARD = "model_registries.upload.unfinished.discard";

const unfinished = (id: string, version: string) =>
  makeUnfinishedUpload({
    id,
    version,
    files: [
      {
        index: 0,
        path: "a",
        size: 10,
        created: true,
        offset: 4,
        complete: false,
      },
    ],
  });

const renderBanner = (uploads: ReturnType<typeof unfinished>[]) => {
  vi.mocked(useUnfinishedUploads).mockReturnValue({
    data: uploads,
  } as unknown as ReturnType<typeof useUnfinishedUploads>);
  return render(
    <UnfinishedUploadsBanner
      workspace="default"
      registry="nfs"
      entry={{ kind: "available" }}
      onStarted={vi.fn()}
    />,
  );
};

describe("UnfinishedUploadsBanner", () => {
  it("lists unfinished sessions and asks before discarding one", () => {
    const mutate = vi.fn();
    vi.mocked(useDiscardUpload).mockReturnValue({
      mutate,
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof useDiscardUpload>);

    renderBanner([unfinished("s1", "v1"), unfinished("s2", "v2")]);

    screen.getByText("model_registries.upload.unfinished.bannerTitle:2");
    fireEvent.click(screen.getAllByRole("button", { name: DISCARD })[0]);
    expect(mutate).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: DISCARD,
      }),
    );
    expect(mutate).toHaveBeenCalledWith({
      target: { workspace: "default", registry: "nfs" },
      upload: unfinished("s1", "v1").remembered,
      files: unfinished("s1", "v1").session.files.length,
    });
  });

  it("shows nothing when no session is left unfinished", () => {
    renderBanner([]);

    expect(
      screen.queryByText(/^model_registries\.upload\.unfinished\.bannerTitle/),
    ).toBeNull();
  });
});
