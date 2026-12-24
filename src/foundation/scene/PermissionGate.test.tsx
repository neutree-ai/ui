import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasAnyPermission: vi.fn(),
  useHasGlobalPermission: vi.fn(),
}));

import {
  useHasAnyPermission,
  useHasGlobalPermission,
} from "@/foundation/hooks/use-has-permission";
import { PermissionGate } from "./PermissionGate";

const gate = () =>
  render(
    <PermissionGate permission="identity_source:read">
      <div>secret page</div>
    </PermissionGate>,
  );

describe("PermissionGate", () => {
  it("renders the page for a permitted user", () => {
    vi.mocked(useHasAnyPermission).mockReturnValue({
      allowed: true,
      isLoading: false,
    });
    gate();
    screen.getByText("secret page");
  });

  it("shows the no-permission state otherwise", () => {
    vi.mocked(useHasAnyPermission).mockReturnValue({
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
    vi.mocked(useHasAnyPermission).mockReturnValue({
      allowed: undefined,
      isLoading: true,
    });
    gate();
    expect(screen.queryByText("secret page")).toBeNull();
    expect(screen.queryByTestId("no-permission")).toBeNull();
  });

  it("asks for a global grant when the page needs one", () => {
    vi.mocked(useHasAnyPermission).mockReturnValue({
      allowed: true,
      isLoading: false,
    });
    vi.mocked(useHasGlobalPermission).mockImplementation((permission) => ({
      allowed: permission === undefined,
      isLoading: false,
    }));
    render(
      <PermissionGate permission="alert:read" global>
        <div>secret page</div>
      </PermissionGate>,
    );
    expect(screen.queryByText("secret page")).toBeNull();
    screen.getByTestId("no-permission");
  });
});
