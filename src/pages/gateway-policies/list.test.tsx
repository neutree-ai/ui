import { type DataProvider, Refine } from "@refinedev/core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { emptyChain } from "@/domains/gateway-policy/lib/chain";
import GatewayPoliciesList from "./list";

const permissions = vi.hoisted(() => ({
  any: true,
  global: false,
  workspace: true,
}));

vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasAnyPermission: () => ({ allowed: permissions.any }),
  useHasWorkspacePermission: () => ({ allowed: permissions.workspace }),
  useHasGlobalPermission: () => ({ allowed: permissions.global }),
  useScopedPermission: () => ({ allowed: permissions.any, isLoading: false }),
}));

afterEach(() => {
  permissions.any = true;
  permissions.global = false;
  permissions.workspace = true;
});

it("shows inherited policies without onboarding and keeps Add scoped to the selected endpoint", async () => {
  const provider = {
    getApiUrl: () => "",
    getList: async () => ({ data: [], total: 0 }),
    custom: async () => ({
      data: [
        {
          workspace: "prod",
          scope_type: "workspace",
          chain: {
            ...emptyChain(),
            request: [{ id: "audit", url: "https://audit.example" }],
          },
        },
      ],
    }),
  } as unknown as DataProvider;
  render(
    <MemoryRouter
      initialEntries={["/prod/gateway-policies?kind=endpoint&name=demo-ie"]}
    >
      <Refine
        dataProvider={{ default: provider }}
        options={{ disableTelemetry: true }}
      >
        <Routes>
          <Route
            path="/:workspace/gateway-policies"
            element={<GatewayPoliciesList />}
          />
        </Routes>
      </Refine>
    </MemoryRouter>,
  );
  await screen.findByText("audit");
  screen.getByRole("heading", { name: "demo-ie" });
  screen.getByRole("link", { name: "gateway_policies.routes" });
  expect(screen.queryByText("gateway_policies.emptyGuideTitle")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "gateway_policies.add" }));
  const picker = within(screen.getByRole("dialog"));
  picker.getByText("demo-ie");
  fireEvent.click(picker.getByText("gateway_policies.types.system_prompt"));
  within(screen.getByRole("dialog")).getByText("demo-ie");
  expect(screen.queryByText("gateway_policies.applyTo")).toBeNull();
});

it("loads the global chain with the global scope only", async () => {
  permissions.global = true;
  const custom = vi.fn(async ({ url }: { url: string }) => ({
    data: [
      {
        scope_type: "global",
        chain: emptyChain(),
      },
    ],
    url,
  }));
  const provider = {
    getApiUrl: () => "",
    getList: async () => ({ data: [], total: 0 }),
    custom,
  } as unknown as DataProvider;
  render(
    <MemoryRouter initialEntries={["/_all_/gateway-policies"]}>
      <Refine
        dataProvider={{ default: provider }}
        options={{ disableTelemetry: true }}
      >
        <Routes>
          <Route
            path="/:workspace/gateway-policies"
            element={<GatewayPoliciesList />}
          />
        </Routes>
      </Refine>
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { name: "gateway_policies.global" });
  expect(custom).toHaveBeenCalledWith(
    expect.objectContaining({
      url: "/gateway_policies?scope_type=global",
    }),
  );
});

it("asks users without global access to select a workspace and keeps the back link", () => {
  render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: "/_all_/gateway-policies",
          state: { back: { to: "/prod/gateway-policies", label: "prod" } },
        },
      ]}
    >
      <Refine
        dataProvider={{
          default: {
            getApiUrl: () => "",
            getList: async () => ({ data: [], total: 0 }),
            custom: async () => ({ data: [] }),
          } as unknown as DataProvider,
        }}
        options={{ disableTelemetry: true }}
      >
        <Routes>
          <Route
            path="/:workspace/gateway-policies"
            element={<GatewayPoliciesList />}
          />
        </Routes>
      </Refine>
    </MemoryRouter>,
  );
  screen.getByText("gateway_policies.pickWorkspace");
  expect(screen.getByRole("link", { name: "prod" }).getAttribute("href")).toBe(
    "/prod/gateway-policies",
  );
});
