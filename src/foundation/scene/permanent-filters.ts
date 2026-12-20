import type { CrudFilter } from "@refinedev/core";

// Refine keeps one filter per field (or conditional key) and operator, and
// the permanent one wins, so this identity tells a permanent filter apart.
export const filterIdentity = (filter: CrudFilter) =>
  `${"field" in filter ? filter.field : filter.key}/${filter.operator}`;

/**
 * The permanent filters to hand Refine when they may change while the table
 * stays mounted. Refine copies the first permanent filters into its own
 * state, so one that is later dropped would keep narrowing the list. Every
 * identity seen before stays in the list without a value, which Refine
 * removes from the query and which overrides the copy it kept.
 */
export const permanentWithTombstones = (
  current: CrudFilter[],
  seen: readonly string[],
): CrudFilter[] => {
  const present = new Set(current.map(filterIdentity));
  const tombstones = seen
    .filter((identity) => !present.has(identity))
    .map((identity): CrudFilter => {
      const cut = identity.lastIndexOf("/");
      const name = identity.slice(0, cut);
      const operator = identity.slice(cut + 1);
      return operator === "or" || operator === "and"
        ? { key: name, operator, value: undefined as never }
        : {
            field: name,
            operator: operator as never,
            value: undefined,
          };
    });
  return [...current, ...tombstones];
};

/**
 * Whether the user narrowed the list. A permanent filter is part of what the
 * page lists, so it alone keeps the page's empty text instead of "No results".
 */
export const hasUserFilters = (
  filters: CrudFilter[],
  permanent: CrudFilter[] = [],
): boolean => {
  const fixed = new Set(permanent.map(filterIdentity));
  return filters.some((filter) => !fixed.has(filterIdentity(filter)));
};
