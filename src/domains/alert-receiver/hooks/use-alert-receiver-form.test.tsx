import { act, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fillField, selectOption } from "@/foundation/testing/interactions";
import { refineForm } from "@/foundation/testing/refine-form";
import { renderForm } from "@/foundation/testing/render-form";

vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasGlobalPermission: vi.fn(() => ({ allowed: true, isLoading: false })),
}));

vi.mock("@/foundation/hooks/use-workspace", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useWorkspace: () => ({ current: "team-a" }),
}));

vi.mock("@/foundation/role/WorkspaceField", () => ({
  default: () => <div>workspace</div>,
}));

import { useHasGlobalPermission } from "@/foundation/hooks/use-has-permission";
import { useAlertReceiverForm } from "./use-alert-receiver-form";

const renderReceiverForm = (action: "create" | "edit") => {
  const rendered = renderForm(
    () => useAlertReceiverForm({ action }),
    (r) => (
      <>
        {r.metadataFields}
        {r.specFields}
      </>
    ),
  );
  const submit = () =>
    act(() =>
      rendered.result.current.form.refineCore.onFinish(
        rendered.result.current.form.getValues(),
      ),
    );
  return { ...rendered, submit };
};

beforeEach(() => {
  vi.mocked(useHasGlobalPermission).mockReturnValue({
    allowed: true,
    isLoading: false,
  });
});

describe("useAlertReceiverForm", () => {
  it("creates a global receiver without a workspace", async () => {
    const { result, submit } = renderReceiverForm("create");
    fillField("metadata.name", "ops");
    fillField("spec.webhook.url", "https://hooks.example.com");
    selectOption("scope", "workspaces.options.global");

    // No workspace field, and no workspace rule to block the save.
    expect(screen.queryByTestId("field-metadata.workspace")).toBeNull();
    const { form } = result.current;
    act(() => form.setValue("metadata.workspace", ""));
    await act(async () => expect(await form.trigger()).toBe(true));
    await submit();

    const sent = refineForm.onFinish.mock.calls[0][0];
    expect(sent.metadata).toEqual({ name: "ops", display_name: "" });
    expect(sent.spec.webhook).toEqual({ url: "https://hooks.example.com" });
  });

  it("offers the global scope only with a global grant", () => {
    vi.mocked(useHasGlobalPermission).mockReturnValue({
      allowed: false,
      isLoading: false,
    });
    renderReceiverForm("create");

    const scope = screen
      .getByTestId("field-scope")
      .querySelector("button") as HTMLButtonElement;
    expect(scope.disabled).toBe(true);
  });

  it("shows a server error code on the field it is about", async () => {
    const { result } = renderReceiverForm("edit");
    const { onMutationError } = (
      refineForm.options as {
        refineCoreProps: { onMutationError: (error: unknown) => void };
      }
    ).refineCoreProps;

    act(() => onMutationError({ code: "10342", message: "out of range" }));

    await waitFor(() =>
      expect(
        result.current.form.getFieldState("spec.webhook.timeout_seconds").error
          ?.message,
      ).toBe("alert_receivers.validation.timeoutRange"),
    );
  });
});
