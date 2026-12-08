import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ModelUploadAction } from "@/domains/model-registry/components/ModelUploadAction";
import type { UploadEntryPoint } from "@/domains/model-registry/lib/model-upload";

vi.mock("@/domains/model-registry/components/ModelUploadDialog", () => ({
  ModelUploadDialog: ({ open }: { open: boolean }) =>
    open ? <div role="dialog" /> : null,
}));
vi.mock(
  "@/domains/model-registry/hooks/use-invalidate-registry-models",
  () => ({
    useInvalidateRegistryModels: () => vi.fn(),
  }),
);

const ACTION = "model_registries.upload.action";

const renderAction = (entry: UploadEntryPoint) =>
  render(
    <ModelUploadAction workspace="default" registry="nfs" entry={entry} />,
  );

describe("ModelUploadAction", () => {
  it("is not offered when hidden", () => {
    renderAction({ kind: "hidden" });

    expect(screen.queryByRole("button", { name: ACTION })).toBeNull();
  });

  it.each([
    { kind: "registryUnavailable", opens: false },
    { kind: "available", opens: true },
  ] as const)("$kind -> opens the dialog: $opens", ({ kind, opens }) => {
    renderAction({ kind });

    const button = screen.getByRole("button", { name: ACTION });
    expect(button).toHaveProperty("disabled", !opens);
    fireEvent.click(button);
    expect(screen.queryAllByRole("dialog")).toHaveLength(opens ? 1 : 0);
  });
});
