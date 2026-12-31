import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("./use-named-api-keys", () => ({
  useNamedApiKeys: () => [
    { id: "k1", metadata: { name: "bot" }, readable: true },
    { id: "k2", metadata: { name: "colleague" }, readable: false },
  ],
}));
vi.mock("@/foundation/scene/ShowButton", () => ({
  ShowButton: ({ children }: { children: unknown }) => (
    <a href="#k">{children as string}</a>
  ),
}));

import { ApiKeyLink } from "./ApiKeyLink";

it("links a key the caller can open by its name", () => {
  render(<ApiKeyLink id="k1" workspace="default" />);
  expect(screen.getByRole("link").textContent).toBe("bot");
});

it("names a key the caller cannot open without a link", () => {
  render(<ApiKeyLink id="k2" workspace="default" />);
  screen.getByText("colleague");
  expect(screen.queryByRole("link")).toBeNull();
});

it.each([
  [true, "gone"],
  [false, "-"],
])(
  "with idWhenMissing %s shows %s for a deleted key",
  (idWhenMissing, text) => {
    const { container } = render(
      <ApiKeyLink
        id="gone"
        workspace="default"
        idWhenMissing={idWhenMissing}
      />,
    );
    expect(container.textContent).toBe(text);
  },
);
