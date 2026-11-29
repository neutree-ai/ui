import { expect, it } from "vitest";
import type { ServiceAccount } from "@/domains/service-account/types";
import { serviceAccountView } from "./service-account-display-list";

const account = (spec: ServiceAccount["spec"] | null) =>
  ({
    id: "sa-1",
    metadata: { name: "worker", display_name: "Worker" },
    spec,
    team_id: 7,
  }) as ServiceAccount;

it("shows a disabled application with its description", () => {
  expect(
    serviceAccountView(
      account({ description: "Calls models", disabled: true }),
    ),
  ).toEqual({
    name: "Worker",
    description: "Calls models",
    disabled: true,
    testId: "worker",
  });
});

it("omits an empty description and reads a missing spec as enabled", () => {
  expect(serviceAccountView(account({ description: "" }))).toMatchObject({
    description: null,
    disabled: false,
  });
  expect(serviceAccountView(account(null))).toMatchObject({
    description: null,
    disabled: false,
  });
});
