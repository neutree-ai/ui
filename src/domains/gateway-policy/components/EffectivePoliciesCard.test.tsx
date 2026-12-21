import { type AuthProvider, type DataProvider, Refine } from "@refinedev/core";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { emptyChain } from "@/domains/gateway-policy/lib/chain";
import { EffectivePoliciesCard } from "./EffectivePoliciesCard";

it.each([false, true])(
  "requests only readable scope details (workspace read: %s)",
  async (read) => {
    const requests: string[] = [];
    const permissions: unknown[] = [];
    const custom = async ({
      url,
      payload,
    }: {
      url: string;
      payload: { workspace: string | null };
    }) => {
      if (url === "/rpc/has_permission") {
        permissions.push(payload.workspace);
        return { data: read && payload.workspace === "prod" };
      }
      requests.push(url);
      if (url.includes("/effective?"))
        return {
          data: {
            stages: {
              ...emptyChain(),
              request: [
                { scope: "global", count: 2 },
                { scope: "route", count: 1 },
              ],
            },
          },
        };
      return {
        data: [
          {
            scope_type: "route",
            workspace: "prod",
            target_kind: "external-endpoint",
            target_name: "chat",
            chain: {
              ...emptyChain(),
              request: [
                {
                  id: "shield",
                  builtin: "system_prompt",
                  fail_mode: "close",
                  config: { prefix: "hello" },
                },
              ],
            },
          },
        ],
      };
    };
    const provider = { getApiUrl: () => "", custom } as unknown as DataProvider;
    const authProvider = {
      getIdentity: async () => ({ id: "viewer" }),
      check: async () => ({ authenticated: true }),
    } as unknown as AuthProvider;
    render(
      <MemoryRouter>
        <Refine
          dataProvider={{ default: provider }}
          authProvider={authProvider}
          options={{ disableTelemetry: true }}
        >
          <EffectivePoliciesCard
            workspace="prod"
            kind="external-endpoint"
            name="chat"
          />
        </Refine>
      </MemoryRouter>,
    );
    await screen.findByText(/gateway_policies.scope.global · 2/);
    await waitFor(() => expect(permissions).toContain("prod"));
    if (read) {
      await screen.findByText(/shield/);
      expect(screen.getByRole("link").getAttribute("href")).toBe(
        "/prod/gateway-policies?kind=external-endpoint&name=chat",
      );
    } else expect(screen.queryByRole("link")).toBeNull();
    expect(requests.filter((url) => !url.includes("/effective?"))).toEqual(
      read
        ? [
            "/gateway_policies?scope_type=route&workspace=prod&target_kind=external-endpoint&target_name=chat",
          ]
        : [],
    );
  },
);
