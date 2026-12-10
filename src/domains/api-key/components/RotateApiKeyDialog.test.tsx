import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mutateAsync = vi.fn();
const openNotification = vi.fn();

vi.mock("@refinedev/core", () => ({
  useCustomMutation: () => ({ mutateAsync }),
  useInvalidate: () => vi.fn(),
  useNotification: () => ({ open: openNotification }),
}));

import { RotateApiKeyDialog } from "./RotateApiKeyDialog";

const confirmRotate = () => {
  const onOpenChange = vi.fn();
  render(
    <RotateApiKeyDialog apiKeyId="key-1" open onOpenChange={onOpenChange} />,
  );
  fireEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "api_keys.rotate.confirm",
    }),
  );
  return onOpenChange;
};

describe("RotateApiKeyDialog", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the new secret once after the confirmation", async () => {
    mutateAsync.mockResolvedValue({ data: "sk_new" });
    const onOpenChange = confirmRotate();

    const result = await screen.findByRole("dialog");
    within(result).getByText("sk_new");
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "/rpc/rotate_api_key",
        values: { p_id: "key-1" },
      }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);

    // The footer button; the corner close icon has the same accessible name.
    fireEvent.click(
      within(result).getByText("buttons.close", { selector: "button" }),
    );
    await waitFor(() => expect(screen.queryByText("sk_new")).toBeNull());
  });

  it("reports a failed rotation", async () => {
    mutateAsync.mockRejectedValue(new Error("boom"));
    confirmRotate();

    await waitFor(() =>
      expect(openNotification).toHaveBeenCalledWith({
        type: "error",
        message: "boom",
      }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
