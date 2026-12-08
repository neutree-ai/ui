import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { SubscriptionExpiryTip } from "./SubscriptionExpiryTip";
import { useLicense } from "./use-license";

vi.mock("./use-license", () => ({ useLicense: vi.fn() }));

it("links to license renewal and stays visible until the license is renewed", () => {
  vi.mocked(useLicense).mockReturnValue({
    isExpiredSubscription: true,
  } as ReturnType<typeof useLicense>);
  const { rerender } = render(
    <MemoryRouter>
      <SubscriptionExpiryTip />
    </MemoryRouter>,
  );
  const tip = screen.getByRole("status");
  within(tip).getByText("license.subscriptionExpired");
  const updateLink = within(tip).getByRole("link", {
    name: "license.update.title",
  });
  expect(updateLink.getAttribute("href")).toBe("/license");
  expect(within(tip).queryByRole("button")).toBeNull();

  vi.mocked(useLicense).mockReturnValue({
    isExpiredSubscription: false,
  } as ReturnType<typeof useLicense>);
  rerender(
    <MemoryRouter>
      <SubscriptionExpiryTip />
    </MemoryRouter>,
  );
  expect(screen.queryByRole("status")).toBeNull();
});
