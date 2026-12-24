import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  endpointCrudFilters,
  type StateFilter,
  stateCrudFilters,
  workspaceCrudFilters,
} from "@/domains/alert/lib/alert-filters";
import { readAlertView, writeAlertView } from "@/domains/alert/lib/alert-view";
import {
  isValidWorkspace,
  useWorkspace,
} from "@/foundation/hooks/use-workspace";

/**
 * The alert list's narrowing, kept in the URL so the endpoint page can link to
 * it: the state choice, the endpoint, and the permanent server filters they
 * and the workspace make.
 */
export const useAlertListFilters = () => {
  const { current } = useWorkspace();
  const workspace = isValidWorkspace(current) ? current : undefined;
  const [searchParams, setSearchParams] = useSearchParams();
  const { state, endpoint } = readAlertView(searchParams);

  const permanent = useMemo(
    () => [
      ...stateCrudFilters(state),
      ...workspaceCrudFilters(workspace),
      ...endpointCrudFilters(endpoint),
    ],
    [state, workspace, endpoint],
  );

  const update = (change: { state: StateFilter } | { endpoint: undefined }) =>
    setSearchParams((params) => writeAlertView(params, change), {
      replace: true,
    });

  return {
    state,
    endpoint,
    permanent,
    setState: (value: StateFilter) => update({ state: value }),
    clearEndpoint: () => update({ endpoint: undefined }),
  };
};
