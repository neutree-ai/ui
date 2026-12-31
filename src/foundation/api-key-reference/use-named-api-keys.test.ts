import { useCustom } from "@refinedev/core";
import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("@refinedev/core", () => ({
  useList: () => ({ data: undefined }),
  useCustom: vi.fn(() => ({ data: undefined })),
}));

import { useNamedApiKeys } from "./use-named-api-keys";

it.each([
  ["default", "default"],
  ["_all_", null],
])("asks for the key names of workspace %s with %s", (workspace, expected) => {
  renderHook(() => useNamedApiKeys(workspace));
  expect(vi.mocked(useCustom).mock.lastCall?.[0]).toMatchObject({
    url: "/rpc/get_api_key_names",
    config: { payload: { p_workspace: expected } },
  });
});
