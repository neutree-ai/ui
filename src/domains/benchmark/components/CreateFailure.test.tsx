import { render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/foundation/scene/ShowButton", () => ({ ShowButton: () => null }));

import { CreateFailure } from "./CreateFailure";

afterEach(() => {
  vi.restoreAllMocks();
});

it("scrolls into view once for each error", () => {
  const scroll = vi
    .spyOn(Element.prototype, "scrollIntoView")
    .mockImplementation(() => {});
  const first = new Error("first");
  const { rerender } = render(<CreateFailure error={first} workspace="ws" />);
  rerender(<CreateFailure error={first} workspace="other" />);
  expect(scroll).toHaveBeenCalledTimes(1);
  rerender(<CreateFailure error={new Error("second")} workspace="ws" />);
  expect(scroll).toHaveBeenCalledTimes(2);
});
