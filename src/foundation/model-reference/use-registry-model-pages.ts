import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  fetchRegistryModels,
  mergeRegistryModelPages,
  nextRegistryModelOffset,
  type RegistryModelError,
  type RegistryModelPage,
} from "@/foundation/model-reference/registry-models";

const PICKER_PAGE_SIZE = 20;

type UseRegistryModelPagesParams = {
  workspace?: string | null;
  registry?: string | null;
  search?: string;
  staleTime?: number;
};

/**
 * Lists the models of one registry for a picker, a page at a time; later pages
 * append. Another workspace, registry or search is another listing and starts
 * from its own first page.
 *
 * A caller that needs one specific page, or an answer to validate against,
 * reads `useRegistryModels` instead.
 */
export const useRegistryModelPages = ({
  workspace,
  registry,
  search,
  staleTime,
}: UseRegistryModelPagesParams) => {
  const canQuery = Boolean(workspace && registry);

  const query = useInfiniteQuery<RegistryModelPage, RegistryModelError>({
    // Under the same prefix as `useRegistryModels`, so a change to the registry
    // invalidates both.
    queryKey: ["registry-models", workspace, registry, "pages", search ?? ""],
    queryFn: ({ pageParam, signal }) =>
      fetchRegistryModels(
        {
          workspace: workspace as string,
          registry: registry as string,
          search,
          limit: PICKER_PAGE_SIZE,
          offset: pageParam as number | undefined,
        },
        signal,
      ),
    getNextPageParam: (_lastPage, pages) => nextRegistryModelOffset(pages),
    enabled: canQuery,
    staleTime,
    // Refine turns this on for every query; here it would list the previous
    // registry's models under the current one while its first page loads.
    keepPreviousData: false,
    // Same reason as `useRegistryModels`: a refusal is a stated answer.
    retry: 1,
  });

  const { hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = query;
  const error = query.error ?? null;
  const models = useMemo(
    () => mergeRegistryModelPages(query.data?.pages ?? []),
    [query.data],
  );

  return {
    models,
    /** Reading the first page or a further one. */
    isLoading: (query.isLoading && canQuery) || isFetchingNextPage,
    error,
    /** Asks for the next page, if there is one. After a failure it waits for
     * `retry`, so scrolling does not repeat a refused request. */
    loadMore: () => {
      if (hasNextPage && !isFetchingNextPage && !error) fetchNextPage();
    },
    retry: () => {
      if (hasNextPage) fetchNextPage();
      else refetch();
    },
  };
};
