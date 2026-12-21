import { render, screen } from "@testing-library/react";
import { type FieldValues, FormProvider, useForm } from "react-hook-form";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pickOption } from "@/foundation/testing/interactions";

const state = vi.hoisted(() => ({
  current: { isLoaded: false, locales: [] as object[] },
}));
vi.mock("./use-server-locales", () => ({
  useServerLocales: () => state.current,
}));

import { FormFieldGroup } from "@/foundation/scene/FormFieldGroup";
import { ServerLocaleSelect } from "./ServerLocaleSelect";

const Field = ({
  value,
  onChange,
}: {
  value: string;
  onChange?: () => void;
}) => {
  const form = useForm<FieldValues>({ defaultValues: { locale: value } });
  return (
    <FormProvider {...form}>
      <FormFieldGroup {...form} name="locale">
        <ServerLocaleSelect onChange={onChange} />
      </FormFieldGroup>
    </FormProvider>
  );
};

const loaded = {
  isLoaded: true,
  locales: [
    { code: "en-US", nativeName: "English", messages: {} },
    { code: "xx-YY", nativeName: "Other", messages: {} },
  ],
};

beforeEach(() => {
  state.current = { isLoaded: false, locales: [] };
});

describe("ServerLocaleSelect", () => {
  it("is disabled and says it is loading until the languages arrive", () => {
    render(<Field value="" />);
    expect(screen.getByRole("combobox")).toHaveProperty("disabled", true);
    screen.getByText("loading");
  });

  it("offers the server's languages by native name and sends the code", () => {
    state.current = loaded;
    const onChange = vi.fn();
    render(<Field value="en-US" onChange={onChange} />);

    pickOption(screen.getByRole("combobox"), "Other");
    expect(onChange).toHaveBeenCalledWith("xx-YY");
  });

  it("keeps showing a stored language the server no longer has", () => {
    state.current = loaded;
    render(<Field value="gone" />);
    expect(screen.getByRole("combobox").textContent).toBe("gone");
  });
});
