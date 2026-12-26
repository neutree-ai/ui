import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("./use-api-keys", () => ({
  useApiKeys: () => [{ id: "k1", metadata: { name: "bot" } }],
}));
vi.mock("@/foundation/scene/ShowButton", () => ({
  ShowButton: ({ children }: { children: unknown }) => (
    <a href="#k">{children as string}</a>
  ),
}));

import { ApiKeyLink } from "./ApiKeyLink";

it("links a key that exists by its name", () => {
  render(<ApiKeyLink id="k1" workspace="default" />);
  expect(screen.getByRole("link").textContent).toBe("bot");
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
