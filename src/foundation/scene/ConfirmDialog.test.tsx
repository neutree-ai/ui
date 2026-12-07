import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ConfirmDialog } from "./ConfirmDialog";

const renderDialog = (onConfirm: () => void | Promise<unknown>) => {
  const onOpenChange = vi.fn();
  render(
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      okText="ok"
      cancelText="cancel"
      onConfirm={onConfirm}
    />,
  );
  return onOpenChange;
};

describe("ConfirmDialog", () => {
  it("closes on confirm when onConfirm returns nothing", () => {
    const onOpenChange = renderDialog(() => {});
    fireEvent.click(screen.getByRole("button", { name: "ok" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("stays open and ignores close until a returned promise settles", async () => {
    let settle = () => {};
    const onOpenChange = renderDialog(
      () => new Promise<void>((resolve) => (settle = resolve)),
    );

    fireEvent.click(screen.getByRole("button", { name: "ok" }));
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "cancel" }).hasAttribute("disabled"),
    ).toBe(true);

    await act(async () => settle());
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
