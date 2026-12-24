import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fillField, selectOption } from "@/foundation/testing/interactions";
import { refineForm } from "@/foundation/testing/refine-form";
import { renderForm } from "@/foundation/testing/render-form";
import { twoServerLocales } from "@/foundation/testing/server-locales";

vi.mock("@/foundation/role/WorkspaceField", () => ({
  default: () => <div>workspace</div>,
}));

const serverLocales = vi.hoisted(() => ({
  current: { isLoaded: false, locales: [] as object[], fallback: "en-US" },
}));
vi.mock("@/foundation/server-locale/use-server-locales", () => ({
  useServerLocales: () => serverLocales.current,
}));
const LOADED = { isLoaded: true, ...twoServerLocales };

beforeEach(() => {
  serverLocales.current = { isLoaded: false, locales: [], fallback: "en-US" };
});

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

const sent = () => refineForm.onFinish.mock.calls.at(-1)?.[0];

describe("useAlertReceiverForm", () => {
  it("creates a receiver for all workspaces: no workspace anywhere", async () => {
    const { submit } = renderReceiverForm("create");
    fillField("metadata.name", "ops");
    fillField("spec.webhook.url", "https://hooks.example.com");
    screen.getByText("alert_receivers.descriptions.workspaceAll");
    await submit();

    expect(sent().metadata).toEqual({ name: "ops", display_name: "" });
    expect(sent().spec.match_labels).toBeNull();
  });

  it("writes a chosen workspace as a match label and warns about gateway alerts", async () => {
    const { result, submit } = renderReceiverForm("create");
    fillField("metadata.name", "ops");
    fillField("spec.webhook.url", "https://hooks.example.com");
    act(() =>
      result.current.form.setValue(
        "match_workspace" as never,
        "team-a" as never,
      ),
    );

    await screen.findByText("alert_receivers.descriptions.workspaceOne");
    await submit();
    expect(sent().spec.match_labels).toEqual({ workspace: "team-a" });
  });

  it("preselects the UI language once the languages arrive and keeps the user's choice", async () => {
    const { result, rerender, submit } = renderReceiverForm("create");
    const locale = () => result.current.form.getValues("spec.locale");
    expect(locale()).toBe("");

    serverLocales.current = LOADED;
    rerender();
    await waitFor(() => expect(locale()).toBe("en-US"));

    selectOption("spec.locale", "Other");
    serverLocales.current = { ...LOADED, locales: [...LOADED.locales] };
    rerender();
    await submit();
    expect(sent().spec.locale).toBe("xx-YY");
  });

  it("does not preselect a language on edit", () => {
    serverLocales.current = LOADED;
    const { result } = renderReceiverForm("edit");
    expect(result.current.form.getValues("spec.locale")).toBe("");
  });

  it("generates a Standard Webhooks secret and refuses one in another format", async () => {
    const { result } = renderReceiverForm("create");
    fireEvent.click(
      screen.getByRole("button", {
        name: "alert_receivers.buttons.generateSecret",
      }),
    );
    expect(result.current.form.getValues("spec.webhook.secret")).toMatch(
      /^whsec_/,
    );

    fillField("spec.webhook.secret", "plain-text");
    await waitFor(() =>
      expect(
        result.current.form.getFieldState("spec.webhook.secret").error?.message,
      ).toBe("alert_receivers.validation.secretFormat"),
    );
  });

  it("sends the TLS fields the user sets and refuses a CA that is not PEM", async () => {
    const { result, submit } = renderReceiverForm("create");
    fillField("metadata.name", "ops");
    fillField("spec.webhook.url", "https://hooks.example.com");
    fireEvent.click(
      within(
        screen.getByTestId("field-spec.webhook.insecure_skip_verify"),
      ).getByRole("checkbox"),
    );

    fillField("spec.webhook.ca_cert", "junk");
    await waitFor(() =>
      expect(
        result.current.form.getFieldState("spec.webhook.ca_cert").error
          ?.message,
      ).toBe("common.tls.pemInvalid"),
    );

    fillField("spec.webhook.ca_cert", "-----BEGIN CERTIFICATE-----\nAA==");
    await submit();
    expect(sent().spec.webhook).toEqual({
      url: "https://hooks.example.com",
      insecure_skip_verify: true,
      ca_cert: "-----BEGIN CERTIFICATE-----\nAA==",
    });
  });

  it("tells an edit that a blank secret keeps the stored one", () => {
    renderReceiverForm("edit");

    screen.getByText("alert_receivers.descriptions.secretKeep");
    expect(
      screen.queryByText("alert_receivers.descriptions.secret"),
    ).toBeNull();
  });

  it("shows a server error code on the field it is about", async () => {
    const { result } = renderReceiverForm("edit");
    const { onMutationError } = (
      refineForm.options as {
        refineCoreProps: { onMutationError: (error: unknown) => void };
      }
    ).refineCoreProps;

    act(() => onMutationError({ code: "10377", message: "bad secret" }));
    act(() => onMutationError({ code: "10367", message: "bad locale" }));

    await waitFor(() =>
      expect(
        result.current.form.getFieldState("spec.webhook.secret").error?.message,
      ).toBe("alert_receivers.validation.secretFormat"),
    );
    expect(
      result.current.form.getFieldState("spec.locale").error?.message,
    ).toBe("alert_receivers.validation.localeUnavailable");
  });

  it("refuses a repeated label key, trimmed, instead of dropping the row", () => {
    renderReceiverForm("create");
    const labels = within(screen.getByTestId("field-spec.match_labels"));
    const addRow = (key: string, value: string) => {
      fireEvent.change(
        labels.getByPlaceholderText("components.variablesInput.newKey"),
        { target: { value: key } },
      );
      const valueInput = labels.getByPlaceholderText(
        "components.variablesInput.newValue",
      );
      fireEvent.change(valueInput, { target: { value } });
      fireEvent.blur(valueInput);
    };

    addRow("env", "prod");
    addRow(" env ", "dev");

    labels.getAllByText("components.variablesInput.duplicateKey");
  });
});
