import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mutateAsync = vi.fn();
const openNotification = vi.fn();
const invalidate = vi.fn();
const load = vi.fn();

vi.mock("@refinedev/core", () => ({
  useCustomMutation: () => ({ mutateAsync }),
  useInvalidate: () => invalidate,
  useNotification: () => ({ open: openNotification }),
}));

vi.mock("@/domains/api-key/components/ApiKeyPolicyFields", () => ({
  ApiKeyPolicyFields: () => <div>Policy fields</div>,
}));

vi.mock("@/domains/api-key/components/ProjectPicker", () => ({
  ProjectPicker: ({ value }: { value: string }) => (
    <div data-testid="project-picker">{value}</div>
  ),
}));

vi.mock("@/domains/api-key/hooks/use-api-key-policy", async () => ({
  ...(await vi.importActual<
    typeof import("@/domains/api-key/hooks/use-api-key-policy")
  >("@/domains/api-key/hooks/use-api-key-policy")),
  useApiKeyDisable: () => ({ disable: vi.fn(), enable: vi.fn() }),
  useApiKeyLimits: () => ({ load }),
  // The card reads each entry's source from the workspace options rather than
  // deriving it from the entry's IE/EE side.
  useModelSourceByValue: () => new Map(),
}));

import type { ComponentProps } from "react";
import { ApiKeyLimitsCard } from "./ApiKeyLimitsCard";

const renderCard = (
  overrides: Partial<ComponentProps<typeof ApiKeyLimitsCard>> = {},
) =>
  render(
    <ApiKeyLimitsCard
      apiKeyId="key-1"
      workspace="default"
      projectId="project-1"
      displayName="Old name"
      description="Old description"
      {...overrides}
    />,
  );

const perModelLimits = {
  allowed_models: [
    { model: "chat", token_limit: 100, used: 100, remaining: 0 },
    { model: "embed", token_limit: 50, used: 10, remaining: 40 },
  ],
  quota_granularity: "per_model",
};

/** Opens a reset button's confirmation and confirms it. */
const confirmReset = async (button: string) => {
  fireEvent.click(await screen.findByRole("button", { name: button }));
  fireEvent.click(
    screen.getByRole("button", { name: "api_keys.quotaReset.confirm" }),
  );
};

describe("ApiKeyLimitsCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    load.mockResolvedValue({ rps: 10 });
    mutateAsync.mockResolvedValue({ data: {} });
  });

  it("reopens and saves per-model limits without resending computed usage or the secret", async () => {
    load.mockResolvedValue({
      disabled: true,
      token_quota: { period: "weekly" },
      allowed_models: [
        {
          model: "chat",
          type: "external",
          token_limit: 12345,
          used: 13000,
          remaining: -655,
        },
      ],
      quota_granularity: "per_model",
      quota_period: "weekly",
      quota_period_start: "2026-11-09",
      quota_resets_at: "2026-11-16",
    });
    renderCard({
      projectId: null,
      displayName: "App key",
      description: "",
      serviceAccountId: "sa-7",
    });
    await screen.findByText("api_keys.limits.statusDisabled");
    fireEvent.click(screen.getByRole("button", { name: "buttons.save" }));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        url: "/rpc/update_api_key_configuration",
        method: "post",
        values: {
          p_api_key_id: "key-1",
          p_project_id: null,
          p_display_name: "App key",
          p_description: "",
          p_limits: {
            disabled: true,
            token_quota: { period: "weekly" },
            allowed_models: [
              { model: "chat", type: "external", token_limit: 12345 },
            ],
          },
        },
      }),
    );
  });

  it("saves the edited display name and description with the configuration", async () => {
    const onSaved = vi.fn();
    renderCard({ onSaved });

    const name = await screen.findByDisplayValue("Old name");
    const description = screen.getByDisplayValue("Old description");
    fireEvent.change(name, { target: { value: "New name" } });
    fireEvent.change(description, { target: { value: "New description" } });
    fireEvent.click(screen.getByRole("button", { name: "buttons.save" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        url: "/rpc/update_api_key_configuration",
        method: "post",
        values: {
          p_api_key_id: "key-1",
          p_project_id: "project-1",
          p_display_name: "New name",
          p_description: "New description",
          p_limits: { rps: 10 },
        },
      }),
    );
    expect(onSaved).toHaveBeenCalled();
    screen.getByDisplayValue("New name");
    screen.getByDisplayValue("New description");
    expect(openNotification).toHaveBeenCalledWith(
      expect.objectContaining({ type: "success" }),
    );
  });

  it("reports a failed save instead of looking like a successful one", async () => {
    // handleSubmit swallows the rejection, so without an explicit notification
    // a failure is indistinguishable from a success on screen.
    mutateAsync.mockRejectedValueOnce(new Error("boom"));
    renderCard();

    const name = await screen.findByDisplayValue("Old name");
    fireEvent.change(name, { target: { value: "New name" } });
    fireEvent.click(screen.getByRole("button", { name: "buttons.save" }));

    await waitFor(() =>
      expect(openNotification).toHaveBeenCalledWith(
        expect.objectContaining({ type: "error" }),
      ),
    );
  });

  it("discards edits when cancelled, and offers it only once something changed", async () => {
    renderCard();

    const name = await screen.findByDisplayValue("Old name");
    const cancel = screen.getByRole("button", {
      name: "buttons.cancel",
    }) as HTMLButtonElement;
    expect(cancel.disabled).toBe(true);

    fireEvent.change(name, { target: { value: "New name" } });
    await waitFor(() => expect(cancel.disabled).toBe(false));

    fireEvent.click(cancel);
    await screen.findByDisplayValue("Old name");
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it.each([
    {
      target: "the whole key",
      limits: { token_quota: { limit: 100, used: 100, remaining: 0 } },
      button: "api_keys.quotaReset.key.action",
      model: null,
    },
    {
      target: "every limited model",
      limits: perModelLimits,
      button: "api_keys.quotaReset.all.action",
      model: null,
    },
    {
      target: "one model",
      limits: perModelLimits,
      button: "api_keys.quotaReset.resetModelLabel:embed",
      model: "embed",
    },
  ])("resets $target", async ({ limits, button, model }) => {
    load.mockResolvedValue(limits);
    renderCard();

    await confirmReset(button);

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "/rpc/reset_api_key_quota",
          values: { p_id: "key-1", p_model: model },
        }),
      ),
    );
  });

  it("warns that a reset leaves the group token pool as it is", async () => {
    load.mockResolvedValue(perModelLimits);
    renderCard();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "api_keys.quotaReset.all.action",
      }),
    );
    screen.getByText("api_keys.quotaReset.groupPoolWarning");
  });

  it("reloads the consumption after a reset and keeps unsaved edits", async () => {
    load.mockResolvedValue(perModelLimits);
    renderCard();
    fireEvent.change(await screen.findByDisplayValue("Old name"), {
      target: { value: "Edited" },
    });
    load.mockResolvedValue({
      ...perModelLimits,
      allowed_models: [
        { model: "chat", token_limit: 100, used: 0, remaining: 100 },
      ],
    });

    await confirmReset("api_keys.quotaReset.all.action");

    await waitFor(() =>
      expect(openNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "success",
          message: "api_keys.quotaReset.success",
        }),
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("button", {
          name: "api_keys.quotaReset.resetModelLabel:embed",
        }),
      ).toBeNull(),
    );
    screen.getByDisplayValue("Edited");
  });
});
