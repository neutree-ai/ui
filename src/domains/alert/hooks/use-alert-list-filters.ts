import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  DEFAULT_STATE_FILTER,
  ENDPOINT_QUERY_PARAM,
  endpointCrudFilters,
  type StateFilter,
  stateCrudFilters,
  toStateFilter,
  workspaceCrudFilters,
} from "@/domains/alert/lib/alert-display";
import {
  isValidWorkspace,
  useWorkspace,
} from "@/foundation/hooks/use-workspace";

const STATE_QUERY_PARAM = "state";

/**
 * The alert list's narrowing, kept in the URL (`?state=`, `?endpoint=`) so the
 * endpoint page can link to it: the state choice, the endpoint, and the
 * permanent server filters they and the workspace make.
 */
export const useAlertListFilters = () => {
  const { current } = useWorkspace();
  const workspace = isValidWorkspace(current) ? current : undefined;
  const [searchParams, setSearchParams] = useSearchParams();
  const state = toStateFilter(searchParams.get(STATE_QUERY_PARAM));
  const endpoint = searchParams.get(ENDPOINT_QUERY_PARAM) || undefined;

  const permanent = useMemo(
    () => [
      ...stateCrudFilters(state),
      ...workspaceCrudFilters(workspace),
      ...endpointCrudFilters(endpoint),
    ],
    [state, workspace, endpoint],
  );

  const setParam = (name: string, value: string | undefined) =>
    setSearchParams(
      (params) => {
        if (value) params.set(name, value);
        else params.delete(name);
        return params;
      },
      { replace: true },
    );

  return {
    state,
    endpoint,
    permanent,
    setState: (value: StateFilter) =>
      setParam(
        STATE_QUERY_PARAM,
        value === DEFAULT_STATE_FILTER ? undefined : value,
      ),
    clearEndpoint: () => setParam(ENDPOINT_QUERY_PARAM, undefined),
  };
};
