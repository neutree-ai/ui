import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import {
  fetchRegistryModels,
  RegistryModelError,
} from "@/foundation/model-reference/registry-models";
import { useRegistryModelPages } from "./use-registry-model-pages";

vi.mock(
  "@/foundation/model-reference/registry-models",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    fetchRegistryModels: vi.fn(),
  }),
);

// 25 models per registry, named after it and filtered by the search term.
const answer: typeof fetchRegistryModels = async ({
  registry,
  search = "",
  limit = 0,
  offset = 0,
}) => {
  const all = Array.from({ length: 25 }, (_, i) => `${registry}-${i}`).filter(
    (name) => name.includes(search),
  );
  return {
    models: all
      .slice(offset, offset + limit)
      .map((name) => ({ name, versions: [] })),
    total: all.length,
    limit,
    freshness: { timestamp: null, cached: false },
  };
};

function renderPages() {
  const client = new QueryClient({
    // Refine's default for every query in the app.
    defaultOptions: { queries: { keepPreviousData: true } },
    logger: { ...console, error: () => {} },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const initialProps: { registry: string; search?: string } = { registry: "a" };
  return renderHook(
    (props: typeof initialProps) =>
      useRegistryModelPages({ workspace: "default", ...props }),
    { wrapper, initialProps },
  );
}

beforeEach(() => {
  vi.mocked(fetchRegistryModels).mockReset().mockImplementation(answer);
});

it("appends the next page, then starts over for another registry or search", async () => {
  const { result, rerender } = renderPages();
  await waitFor(() => expect(result.current.models).toHaveLength(20));

  act(() => result.current.loadMore());
  await waitFor(() => expect(result.current.models).toHaveLength(25));
  expect(result.current.models[24].name).toBe("a-24");

  rerender({ registry: "b" });
  expect(result.current.models).toEqual([]);
  await waitFor(() => expect(result.current.models).toHaveLength(20));
  expect(result.current.models[0].name).toBe("b-0");

  rerender({ registry: "b", search: "b-24" });
  await waitFor(() => expect(result.current.models).toHaveLength(1));
});

it("keeps the listed models when the next page fails, and reads it again only on retry", async () => {
  const { result } = renderPages();
  await waitFor(() => expect(result.current.models).toHaveLength(20));

  vi.mocked(fetchRegistryModels).mockRejectedValue(
    new RegistryModelError(500, { message: "registry went away" }),
  );
  act(() => result.current.loadMore());
  await waitFor(() => expect(result.current.error).not.toBeNull(), {
    timeout: 3000,
  });
  expect(result.current.models).toHaveLength(20);

  vi.mocked(fetchRegistryModels).mockReset().mockImplementation(answer);
  act(() => result.current.loadMore());
  expect(fetchRegistryModels).not.toHaveBeenCalled();

  act(() => result.current.retry());
  await waitFor(() => expect(result.current.models).toHaveLength(25));
  expect(result.current.error).toBeNull();
});
