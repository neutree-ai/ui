import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { fillField } from "@/foundation/testing/interactions";
import { refineForm } from "@/foundation/testing/refine-form";
import { renderForm } from "@/foundation/testing/render-form";

const { useCustom, useList, useQuery } = vi.hoisted(() => ({
  useCustom: vi.fn(),
  useList: vi.fn(),
  useQuery: vi.fn(),
}));
vi.mock("@refinedev/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@refinedev/core")>()),
  useCustom,
  useList,
}));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQuery,
}));
vi.mock("@/foundation/hooks/use-workspace", () => ({
  ALL_WORKSPACES: "_all_",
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
vi.mock("@/foundation/role/TimeRangePicker", () => ({
  TimeRangePicker: ({ onChange }: { onChange: (value: object) => void }) => (
    <button
      type="button"
      onClick={() => onChange({ start: "2026-12-01", end: "2026-12-02" })}
    >
      other time range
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
  useList.mockReturnValue({ data: { data: [{ id: "k1" }] } });
  useCustom.mockReset();
  useCustom.mockReturnValue({ data: undefined });
  useQuery.mockReset();
  useQuery.mockReturnValue({
    data: {
      endpoints: [{ name: "chat", type: "endpoint" }],
      models: ["qwen"],
      api_key_ids: ["k1"],
    },
  });
});

const pick = (filter: string, option: string) => {
  fireEvent.click(screen.getByRole("combobox", { name: filter }));
  fireEvent.click(screen.getByRole("option", { name: new RegExp(option) }));
};

it("clears the filters of the workspace when it changes", async () => {
  const { result } = show();
  const { setValue, getValues } = result.current.form;
  pick("ai_traces.filters.endpointType", "endpointTypes.endpoint$");
  pick("ai_traces.filters.endpoint", "chat");
  pick("ai_traces.filters.model", "qwen");
  act(() => setValue("api_key_id", "k1"));
  expect(getValues("endpoint")).toBe("chat");
  expect(getValues("model")).toBe("qwen");

  fireEvent.click(screen.getByRole("button", { name: "other workspace" }));

  expect(getValues(["endpoint", "model", "api_key_id"])).toEqual(["", "", ""]);
  expect(getValues("endpoint_type")).toBe("endpoint");
  expect(useList.mock.lastCall?.[0].meta.workspace).toBe("other");
  expect(useQuery.mock.lastCall?.[0].queryKey[1].workspace).toBe("other");
});

it("takes the type of the picked endpoint when no type is chosen", () => {
  useQuery.mockReturnValue({
    data: { endpoints: [{ name: "hosted", type: "external-endpoint" }] },
  });
  const { result } = show();
  pick("ai_traces.filters.endpoint", "hosted");
  expect(result.current.form.getValues(["endpoint", "endpoint_type"])).toEqual([
    "hosted",
    "external-endpoint",
  ]);
});

it("clears the endpoint when the type changes", () => {
  const { result } = show();
  pick("ai_traces.filters.endpoint", "chat");
  expect(result.current.form.getValues("endpoint_type")).toBe("endpoint");
  pick("ai_traces.filters.endpointType", "externalEndpoint");
  expect(result.current.form.getValues(["endpoint", "endpoint_type"])).toEqual([
    "",
    "external-endpoint",
  ]);
});

const loaded = (endpoint: string, model: string) => ({
  data: {
    endpoints: [{ name: endpoint, type: "endpoint" }],
    models: [model],
    api_key_ids: ["k1"],
  },
  isSuccess: true,
  isFetching: false,
});

it.each([
  ["API key", "api_key_id", "k1"],
  ["time range", "window", { start: "2026-12-01", end: "2026-12-02" }],
])(
  "drops names the log no longer lists once the options of a new %s load",
  (_, field, value) => {
    useQuery.mockReturnValue(loaded("chat", "qwen"));
    const { result, rerender } = show();
    const names = () => result.current.form.getValues(["endpoint", "model"]);
    pick("ai_traces.filters.endpoint", "chat");
    pick("ai_traces.filters.model", "qwen");

    useQuery.mockReturnValue({ isSuccess: false, isFetching: true });
    if (field === "window") {
      fireEvent.click(screen.getByRole("button", { name: "other time range" }));
    } else {
      fireEvent.click(
        screen.getByRole("combobox", { name: "ai_traces.filters.apiKey" }),
      );
      fireEvent.click(screen.getAllByRole("option")[1]);
    }
    expect(result.current.form.getValues(field)).toEqual(value);
    expect(names()).toEqual(["chat", "qwen"]);

    useQuery.mockReturnValue({ isSuccess: false, isFetching: false });
    rerender();
    expect(names()).toEqual(["chat", "qwen"]);

    useQuery.mockReturnValue(loaded("chat", "llama"));
    rerender();
    expect(names()).toEqual(["chat", ""]);
  },
);

it("drops the type a picked endpoint set when that endpoint is cleared", () => {
  const { result } = show();
  const names = () =>
    result.current.form.getValues(["endpoint", "endpoint_type"]);
  pick("ai_traces.filters.endpoint", "chat");
  expect(names()).toEqual(["chat", "endpoint"]);
  pick("ai_traces.filters.endpoint", "allEndpoints");
  expect(names()).toEqual(["", ""]);

  pick("ai_traces.filters.endpoint", "chat");
  fireEvent.click(screen.getByRole("button", { name: "other workspace" }));
  expect(names()).toEqual(["", ""]);
});

/** A log where k1 used only the external `hosted`; all keys list only `chat`. */
const logOfTwoKeys = () => {
  const answers = new Map<string, object>();
  useQuery.mockImplementation(({ queryKey: [, args] }) => {
    const { api_key_id, endpoint_type } = args;
    const id = `${api_key_id}/${endpoint_type}`;
    const [name, type, models] = api_key_id
      ? ["hosted", "external-endpoint", ["qwen", "gpt"]]
      : ["chat", "endpoint", ["qwen", "llama"]];
    const matches = !endpoint_type || endpoint_type === type;
    if (!answers.has(id)) {
      answers.set(id, {
        endpoints: matches ? [{ name, type }] : [],
        models: matches ? models : [],
        api_key_ids: ["k1"],
      });
    }
    return { data: answers.get(id), isSuccess: true, isFetching: false };
  });
};
const pickKey = () => {
  fireEvent.click(
    screen.getByRole("combobox", { name: "ai_traces.filters.apiKey" }),
  );
  fireEvent.click(screen.getAllByRole("option")[1]);
};
const TYPE = "ai_traces.filters.endpointType";

it.each([
  ["resets a type the endpoint set, keeps a listed model", [], "qwen", ""],
  ["resets a type the endpoint set, drops an unlisted model", [], "llama", ""],
  ["keeps a type picked by hand", ["endpointTypes.endpoint$"], "", "endpoint"],
])("a new key without the endpoint: %s", (_, types, model, type) => {
  logOfTwoKeys();
  const { result } = show();
  for (const name of types) pick(TYPE, name);
  pick("ai_traces.filters.endpoint", "chat");
  if (model) pick("ai_traces.filters.model", model);

  pickKey();

  expect(
    result.current.form.getValues(["endpoint", "endpoint_type", "model"]),
  ).toEqual(["", type, model === "qwen" ? "qwen" : ""]);
});

it("keeps a type changed by hand after an endpoint set one", () => {
  logOfTwoKeys();
  const { result } = show();
  pick("ai_traces.filters.endpoint", "chat");
  pick(TYPE, "externalEndpoint");
  pick(TYPE, "endpointTypes.endpoint$");
  pick("ai_traces.filters.endpoint", "chat");

  pickKey();

  expect(result.current.form.getValues(["endpoint", "endpoint_type"])).toEqual([
    "",
    "endpoint",
  ]);
});

it("offers the named keys of the range and keeps a chosen one", () => {
  useCustom.mockReturnValue({
    data: { data: [{ id: "k2", name: "colleague" }] },
  });
  const found = (ids: string[]) =>
    useQuery.mockReturnValue({
      data: { api_key_ids: ids, api_key_ids_truncated: false },
    });
  found(["k2", "unnamed"]);
  const { rerender } = show();
  const filter = () =>
    screen.getByRole("combobox", { name: "ai_traces.filters.apiKey" });
  fireEvent.click(filter());
  expect(screen.getAllByRole("option").map((el) => el.textContent)).toEqual([
    "ai_traces.filters.allApiKeys",
    "colleague",
  ]);
  fireEvent.click(screen.getByRole("option", { name: "colleague" }));

  found([]);
  rerender();
  expect(filter().textContent).toBe("colleague");
});

it("asks for the names of the chosen API key only", () => {
  const { result } = show();
  act(() => result.current.form.setValue("api_key_id", "k1"));
  const { queryKey, keepPreviousData } = useQuery.mock.lastCall?.[0] ?? {};
  expect(queryKey[1].api_key_id).toBe("k1");
  expect(keepPreviousData).toBe(false);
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
