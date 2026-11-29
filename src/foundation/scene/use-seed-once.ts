import { useEffect, useRef } from "react";

/**
 * The part of a react-query result a seed reads; `undefined` when there is no
 * query at all (a create-only form), which never seeds.
 */
type FetchState = { isFetchedAfterMount: boolean } | undefined;

/**
 * Runs `seed` once: the first time `ready` holds after `query` has fetched
 * since this component mounted.
 *
 * A remounted page receives react-query's cached copy first and refetches it
 * in the background; invalidation only marks an unmounted query stale, it does
 * not drop the copy. Rendered data follows the refetch by itself, but a value
 * copied into form state once is never copied again, so a seed taken from the
 * cached copy would keep it. Waiting for `isFetchedAfterMount` makes the seed
 * read what the server returned for this visit. A refetch that fails also
 * counts as fetched, so the seed then falls back to the cached copy rather
 * than never running.
 */
export function useSeedOnce(
  query: FetchState,
  ready: boolean,
  seed: () => void,
) {
  const seeded = useRef(false);
  const fresh = Boolean(query?.isFetchedAfterMount);

  // biome-ignore lint/correctness/useExhaustiveDependencies: only the fresh/ready transition triggers the seed; callers pass a new closure every render, and the one from that render is the one to run.
  useEffect(() => {
    if (seeded.current || !fresh || !ready) return;
    seeded.current = true;
    seed();
  }, [fresh, ready]);
}
