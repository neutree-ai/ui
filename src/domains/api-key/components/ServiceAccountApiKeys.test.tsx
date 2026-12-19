import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, it, vi } from "vitest";
import type { ApiKey } from "@/domains/api-key/types";

const state = vi.hoisted(() => ({ keys: [] as ApiKey[] }));

vi.mock("@refinedev/core", () => ({
  useDelete: () => ({ mutateAsync: vi.fn() }),
  useInvalidate: () => vi.fn(),
  useList: () => ({
    data: { data: state.keys },
    error: null,
    isLoading: false,
  }),
  useNavigation: () => ({ show: vi.fn() }),
}));

vi.mock("@/domains/api-key/hooks/use-api-key-policy", () => ({
  useApiKeyDisable: () => ({ disable: vi.fn(), enable: vi.fn() }),
}));

vi.mock("@/foundation/role/Timestamp", () => ({
  default: () => null,
}));

vi.mock("@/foundation/scene/ShowPage", () => ({
  ShowPage: {
    Section: ({
      children,
      ...props
    }: {
      children: ReactNode;
      "data-testid"?: string;
    }) => <section data-testid={props["data-testid"]}>{children}</section>,
  },
}));

import { ServiceAccountApiKeys } from "./ServiceAccountApiKeys";

const key = (id: string, limits: ApiKey["spec"]["limits"]): ApiKey =>
  ({
    id,
    metadata: {
      name: id,
      display_name: id,
      workspace: "default",
      deletion_timestamp: null,
      creation_timestamp: "2026-01-01T00:00:00Z",
    },
    spec: {
      quota: 0,
      description: "",
      limits,
    },
    status: null,
  }) as ApiKey;

describe("ServiceAccountApiKeys", () => {
  it("uses the shared empty value for a key without limits and keeps summaries", () => {
    state.keys = [
      key("unlimited", {}),
      key("monthly", {
        token_quota: { limit: 1_000_000, period: "monthly" },
      }),
    ];

    render(
      <ServiceAccountApiKeys
        serviceAccountId="sa-1"
        serviceAccountName="worker"
        canCreate={false}
        canUpdate={false}
        canDelete={false}
      />,
    );

    within(screen.getByTestId("sa-api-key-unlimited")).getByTestId(
      "empty-value",
    );
    within(screen.getByTestId("sa-api-key-monthly")).getByText(
      /api_keys\.limits\.periods\.monthly/,
    );
  });
});
