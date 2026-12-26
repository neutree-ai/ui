import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { Metadata } from "@/foundation/types/basic-types";

const { mutateAsync, invalidate, toast } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  invalidate: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@refinedev/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@refinedev/core")>()),
  useUpdate: () => ({ mutateAsync }),
  useInvalidate: () => invalidate,
}));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/foundation/scene/Table", () => ({
  RowAction: ({ title, ...props }: { title: string }) => (
    <button type="button" {...props}>
      {title}
    </button>
  ),
}));

import { ResourceCancelAction, ResourceCancelProvider } from "./ResourceCancel";

const record = {
  metadata: { name: "morning", workspace: "default" } as Metadata,
  spec: { endpoint: "chat", cancel: false },
};

const cancel = () => {
  render(
    <ResourceCancelProvider
      resource="datasets"
      texts={{
        title: "Cancel?",
        description: ({ metadata }) => `Stops ${metadata.name}`,
        confirm: "Yes",
        keep: "No",
        success: "Stopping",
        failed: "Failed",
        noRow: "Nothing changed",
      }}
    >
      <ResourceCancelAction record={record} title="Cancel" />
    </ResourceCancelProvider>,
  );
  fireEvent.click(screen.getByText("Cancel"));
  screen.getByText("Stops morning");
  fireEvent.click(screen.getByRole("button", { name: "Yes" }));
};

beforeEach(() => vi.clearAllMocks());

it("cancels after confirmation with the whole spec", async () => {
  mutateAsync.mockResolvedValue({ data: record });
  cancel();

  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Stopping"));
  expect(mutateAsync.mock.lastCall?.[0]).toMatchObject({
    resource: "datasets",
    id: "morning",
    values: { spec: { endpoint: "chat", cancel: true } },
    meta: { workspace: "default" },
  });
});

it("reports a cancel that changed no row", async () => {
  mutateAsync.mockResolvedValue({ data: undefined });
  cancel();

  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith("Nothing changed"),
  );
  expect(invalidate).toHaveBeenCalled();
});
