import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useScopedPermission: vi.fn(),
}));

import { useScopedPermission } from "@/foundation/hooks/use-has-permission";
import { PermissionGate } from "./PermissionGate";

const gate = () =>
  render(
    <PermissionGate permission="identity_source:read">
      <div>secret page</div>
    </PermissionGate>,
  );

describe("PermissionGate", () => {
  it("renders the page for a permitted user", () => {
    vi.mocked(useScopedPermission).mockReturnValue({
      allowed: true,
      isLoading: false,
    });
    gate();
    screen.getByText("secret page");
  });

  it("shows the no-permission state otherwise", () => {
    vi.mocked(useScopedPermission).mockReturnValue({
      allowed: false,
      isLoading: false,
    });
    gate();
    expect(screen.queryByText("secret page")).toBeNull();
    expect(screen.getByTestId("no-permission").textContent).toBe(
      "common.messages.noPermission",
    );
  });

  it("renders nothing of the page while checking", () => {
    vi.mocked(useScopedPermission).mockReturnValue({
      allowed: undefined,
      isLoading: true,
    });
    gate();
    expect(screen.queryByText("secret page")).toBeNull();
    expect(screen.queryByTestId("no-permission")).toBeNull();
  });

  it.each(["global", "workspace"] as const)(
    "asks in the %s scope when the page needs it",
    (scope) => {
      vi.mocked(useScopedPermission).mockImplementation((_, asked) => ({
        allowed: asked !== scope,
        isLoading: false,
      }));
      render(
        <PermissionGate permission="alert:read" scope={scope}>
          <div>secret page</div>
        </PermissionGate>,
      );
      expect(screen.queryByText("secret page")).toBeNull();
      screen.getByTestId("no-permission");
    },
  );
});
