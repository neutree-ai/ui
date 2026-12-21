import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { fillField, selectOption } from "@/foundation/testing/interactions";
import { refineForm } from "@/foundation/testing/refine-form";
import { renderForm } from "@/foundation/testing/render-form";

const useList = vi.hoisted(() => vi.fn());
vi.mock("@refinedev/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@refinedev/core")>()),
  useList,
}));
vi.mock("@/foundation/hooks/use-workspace", () => ({
  useWorkspace: () => ({ current: "default" }),
  isValidWorkspace: (workspace: string) => !!workspace,
}));
vi.mock("@/foundation/role/WorkspaceField", () => ({
  default: ({ onChange }: { onChange?: (value: string) => void }) => (
    <button type="button" onClick={() => onChange?.("other")}>
      other workspace
    </button>
  ),
}));

import { useDatasetForm } from "./use-dataset-form";

const show = () => renderForm(useDatasetForm, (hook) => hook.fields);

const failWith = (error: unknown) =>
  act(() => {
    const core = refineForm.options?.refineCoreProps as {
      onMutationError: (error: unknown) => void;
    };
    core.onMutationError(error);
  });

beforeEach(() => {
  useList.mockReset();
  useList.mockReturnValue({
    data: { data: [{ metadata: { name: "chat", workspace: "default" } }] },
  });
});

it("submits the picked endpoint and drops it when the workspace changes", async () => {
  const { result } = show();
  selectOption("endpoint", "chat");
  expect(result.current.form.getValues("endpoint")).toBe("chat");

  fireEvent.click(screen.getByRole("button", { name: "other workspace" }));

  expect(result.current.form.getValues("endpoint")).toBe("");
  expect(useList.mock.lastCall?.[0].meta.workspace).toBe("other");
});

it("refuses a maximum above the limit", async () => {
  show();
  fillField("max_requests", 5001);
  await screen.findByText("datasets.validation.maxRequests");
});

it.each([
  ["10370", "datasets.errors.invalidSpec"],
  ["10371", "datasets.errors.traceReadRequired"],
  ["42501", "datasets.errors.createForbidden"],
])("explains error %s above the form", (code, text) => {
  show();
  failWith({ code, message: "raw" });
  // The error table passes the server hint, empty here.
  screen.getByText(`${text}:`);
});

it("reports a taken name on the name field", async () => {
  const { result } = show();
  failWith({ code: "23505", message: "duplicate key" });
  expect(
    result.current.form.getFieldState("metadata.name").error?.message,
  ).toBe("datasets.errors.nameTaken");
});
