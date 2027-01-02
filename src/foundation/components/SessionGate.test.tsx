import { Refine } from "@refinedev/core";
import { act, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { SessionGate } from "./SessionGate";

const check = vi.fn();

const renderSignedIn = async () => {
  check.mockResolvedValueOnce({ authenticated: true });
  render(
    <Refine
      authProvider={{
        check,
        login: vi.fn(),
        logout: vi.fn(),
        onError: vi.fn(),
      }}
      options={{ disableTelemetry: true }}
    >
      <SessionGate fallback="login page">
        <input aria-label="draft" />
      </SessionGate>
    </Refine>,
  );
  return screen.findByLabelText("draft");
};

const reconnect = () =>
  act(async () => {
    window.dispatchEvent(new Event("online"));
  });

beforeEach(() => {
  check.mockReset();
});

it("keeps the page mounted while the session is checked again", async () => {
  const input = await renderSignedIn();
  check.mockReturnValueOnce(new Promise(() => {}));

  await reconnect();

  expect(check).toHaveBeenCalledTimes(2);
  expect(screen.getByLabelText("draft")).toBe(input);
});

it("shows the fallback once the check says the session is gone", async () => {
  await renderSignedIn();
  check.mockResolvedValueOnce({ authenticated: false });

  await reconnect();

  await screen.findByText("login page");
  expect(screen.queryByLabelText("draft")).toBeNull();
});
