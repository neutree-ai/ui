import { fireEvent, render, screen } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { expect, it, vi } from "vitest";
import { useOemConfig } from "@/foundation/oem-config/use-oem-config";
import { useOemConfigForm } from "@/pages/oem-config/use-oem-config-form";
import { OemConfigShow } from "./show";

vi.mock("@/foundation/oem-config/use-oem-config", () => ({
  useOemConfig: vi.fn(),
}));
vi.mock("@/pages/oem-config/use-oem-config-form", () => ({
  useOemConfigForm: vi.fn(),
}));
vi.mock("@/foundation/scene/ResourceForm", () => ({
  ResourceForm: ({ children }: PropsWithChildren) => <form>{children}</form>,
}));

const config = { metadata: { name: "default" } };
const failure = new Error("HTTP 500");

function renderPage(list: object, record?: object) {
  const refetchList = vi.fn();
  const refetchRecord = vi.fn();
  vi.mocked(useOemConfig).mockReturnValue({
    refetch: refetchList,
    ...list,
  } as unknown as ReturnType<typeof useOemConfig>);
  vi.mocked(useOemConfigForm).mockReturnValue({
    form: {
      refineCore: { query: record && { refetch: refetchRecord, ...record } },
    },
    formFields: <input aria-label="brand" />,
  } as unknown as ReturnType<typeof useOemConfigForm>);
  render(<OemConfigShow />);
  return { list: refetchList, record: refetchRecord };
}

it.each([
  { read: "list" as const, list: { error: failure }, record: undefined },
  {
    read: "record" as const,
    list: { oemConfig: config },
    record: { isError: true },
  },
])(
  "replaces the form with a retry when the $read read fails",
  ({ read, list, record }) => {
    const refetch = renderPage(list, record);

    screen.getByText("oem_configs.loadFailed");
    expect(screen.queryByLabelText("brand")).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "oem_configs.buttons.retry" }),
    );
    expect(refetch[read]).toHaveBeenCalledOnce();
  },
);

it.each([
  { state: "no config exists", list: {}, record: undefined },
  {
    state: "a refetch fails after the config loaded",
    list: { oemConfig: config, error: failure },
    record: { isError: true, data: { data: config } },
  },
])("keeps the form when $state", ({ list, record }) => {
  renderPage(list, record);

  screen.getByLabelText("brand");
  expect(screen.queryByText("oem_configs.loadFailed")).toBeNull();
});
