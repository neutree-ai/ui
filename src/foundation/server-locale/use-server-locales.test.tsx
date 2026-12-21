import { type DataProvider, Refine } from "@refinedev/core";
import { QueryClient } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "@/foundation/lib/i18n";
import { useServerLocales } from "./use-server-locales";

const custom = vi.fn();
const dataProvider = {
  custom,
  getList: vi.fn(),
  getApiUrl: () => "",
} as unknown as DataProvider;

const wrapper = ({ children }: { children: ReactNode }) => (
  <Refine
    dataProvider={dataProvider}
    options={{
      disableTelemetry: true,
      reactQuery: { clientConfig: new QueryClient() },
    }}
  >
    {children}
  </Refine>
);

const response = {
  data: {
    fallback: "en-US",
    locales: [
      {
        code: "en-US",
        nativeName: "English",
        messages: { probe: { text: "From the server" } },
      },
    ],
  },
};

describe("useServerLocales", () => {
  it("stops waiting after a failure, then loads the text on a background retry", async () => {
    custom.mockRejectedValueOnce(new Error("down")).mockResolvedValue(response);
    const { result } = renderHook(() => useServerLocales(), { wrapper });
    expect(result.current.isWaiting).toBe(true);

    await waitFor(() => expect(result.current.isWaiting).toBe(false));
    expect(result.current.isLoaded).toBe(false);

    await waitFor(() => expect(result.current.isLoaded).toBe(true), {
      timeout: 3000,
    });
    expect(result.current.locales.map((locale) => locale.code)).toEqual([
      "en-US",
    ]);
    const key = "probe.text";
    expect(i18n.t(key, { ns: "server", lng: "en-US" })).toBe("From the server");
    expect(custom).toHaveBeenCalledWith(
      expect.objectContaining({ url: "/locales", method: "get" }),
    );
  });
});
