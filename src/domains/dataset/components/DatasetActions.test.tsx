import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { makeDataset } from "../testing/builders";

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

import { DatasetCancelAction, DatasetCancelProvider } from "./DatasetActions";

const building = makeDataset({ status: { phase: "Building" } });

const cancel = () => {
  render(
    <DatasetCancelProvider>
      <DatasetCancelAction dataset={building} />
    </DatasetCancelProvider>,
  );
  fireEvent.click(screen.getByText("datasets.cancel.action"));
  fireEvent.click(
    screen.getByRole("button", { name: "datasets.cancel.confirm" }),
  );
};

beforeEach(() => vi.clearAllMocks());

it("cancels after confirmation with the whole spec", async () => {
  mutateAsync.mockResolvedValue({ data: building });
  cancel();

  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("datasets.cancel.success"),
  );
  expect(mutateAsync.mock.lastCall?.[0]).toMatchObject({
    id: "morning",
    values: { spec: { ...building.spec, cancel: true } },
    meta: { workspace: "default" },
  });
});

it("reports a cancel that changed no row", async () => {
  mutateAsync.mockResolvedValue({ data: undefined });
  cancel();

  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith("datasets.cancel.noPermission"),
  );
  expect(invalidate).toHaveBeenCalled();
});
