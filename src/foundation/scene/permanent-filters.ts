import type { CrudFilter } from "@refinedev/core";

// Refine keeps one filter per field (or conditional key) and operator, and
// the permanent one wins, so this identity tells a permanent filter apart.
const filterIdentity = (filter: CrudFilter) =>
  `${"field" in filter ? filter.field : filter.key}/${filter.operator}`;

/**
 * The filters the user added: the search box and the page's own filter
 * controls. A permanent filter is part of what the page lists, so it is left
 * out; it alone keeps the page's empty text instead of "No results".
 */
export const userFilters = (
  filters: CrudFilter[],
  permanent: CrudFilter[],
): CrudFilter[] => {
  const fixed = new Set(permanent.map(filterIdentity));
  return filters.filter((filter) => !fixed.has(filterIdentity(filter)));
};
