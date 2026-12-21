import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fillField, selectOption } from "@/foundation/testing/interactions";
import { refineForm } from "@/foundation/testing/refine-form";
import { renderForm } from "@/foundation/testing/render-form";

const { useList, show } = vi.hoisted(() => ({
  useList: vi.fn(),
  show: vi.fn(),
}));
vi.mock("@refinedev/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@refinedev/core")>()),
  useList,
  useNavigation: () => ({ show }),
}));
vi.mock("@/foundation/hooks/use-workspace", () => ({
  useWorkspace: () => ({ current: "default" }),
  isValidWorkspace: (workspace: string) => !!workspace,
}));
vi.mock("@/foundation/role/WorkspaceField", () => ({
  default: () => null,
}));
vi.mock("@/foundation/scene/ShowButton", () => ({
  ShowButton: ({ recordItemId }: { recordItemId: string }) => (
    <a href={`#${recordItemId}`}>{recordItemId}</a>
  ),
}));

import { useBenchmarkForm } from "./use-benchmark-form";

type CoreProps = {
  onMutationError: (error: unknown) => void;
  onMutationSuccess: (result: unknown) => void;
};
const core = () => refineForm.options?.refineCoreProps as CoreProps;
const render = () => renderForm(useBenchmarkForm, (hook) => hook.fields);

beforeEach(() => {
  vi.clearAllMocks();
  const lists: Record<string, unknown[]> = {
    endpoints: [
      {
        metadata: { name: "chat" },
        spec: { model: { name: "qwen", task: "" } },
      },
    ],
    datasets: [{ metadata: { name: "fixed-1k-128" }, status: {} }],
  };
  const results = Object.fromEntries(
    Object.entries(lists).map(([name, data]) => [name, { data: { data } }]),
  );
  useList.mockImplementation(({ resource }) => results[resource]);
});

it("needs an endpoint only: the dataset and the name fill in", async () => {
  const { result } = render();
  selectOption("endpoint", /^chat/);

  const { endpoint, dataset, metadata } = result.current.form.getValues();
  expect({ endpoint, dataset }).toEqual({
    endpoint: "chat",
    dataset: "fixed-1k-128",
  });
  expect(metadata.name).toMatch(/^chat-\d{4}-\d{4}$/);
});

it("updates the total and refuses a concurrency given twice", async () => {
  render();
  screen.getByText("benchmarks.form.total:1,060");
  fireEvent.click(
    screen.getByRole("button", { name: "benchmarks.form.addLevel" }),
  );
  screen.getByText("benchmarks.form.total:2,340");

  fireEvent.change(
    screen.getByRole("spinbutton", { name: "benchmarks.form.concurrencyOf:2" }),
    { target: { value: "1" } },
  );
  await screen.findByText(/^benchmarks\.validation\.concurrencyTwice/);
});

it("keeps an invalid time limit in sight", async () => {
  render();
  const settings = screen.getByRole("button", {
    name: /benchmarks\.form\.advanced/,
  });
  fireEvent.click(settings);
  fillField("timeout_minutes", 241);
  await screen.findByText("benchmarks.validation.timeout");
  fireEvent.click(settings);
  screen.getByText("benchmarks.validation.timeout");
});

it("opens the new benchmark", () => {
  render();
  core().onMutationSuccess({
    data: { metadata: { name: "run", workspace: "default" } },
  });
  expect(show).toHaveBeenCalledWith("benchmarks", "run", "push", {
    workspace: "default",
  });
});

describe("a refused create", () => {
  const failWith = (error: unknown) => act(() => core().onMutationError(error));

  it("links the benchmark that is already running", () => {
    render();
    // The message must not be mistaken for a taken name.
    failWith({ code: "10384", message: "already exists", hint: "other-run" });
    screen.getByText("benchmarks.errors.alreadyRunningNamed:other-run");
    expect(screen.getByRole("link").getAttribute("href")).toBe("#other-run");
  });

  it("explains an invalid spec and names the field", () => {
    render();
    failWith({ code: "10380", message: "raw", hint: "spec.levels" });
    screen.getByText(/^benchmarks\.errors\.invalidSpec/);
    screen.getByText("spec.levels");
  });

  it("reports a taken name on the name field", async () => {
    const { result } = render();
    failWith({ code: "23505", message: "duplicate key" });
    await waitFor(() =>
      expect(
        result.current.form.getFieldState("metadata.name").error?.message,
      ).toBe("benchmarks.errors.nameTaken"),
    );
  });
});
