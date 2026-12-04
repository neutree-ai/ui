import { useCallback, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import {
  readUsageView,
  type UsageView,
  writeUsageView,
} from "@/pages/model-usage/lib/usage-view";

/**
 * The page's view, kept in the URL. A new scope is a new history entry; the
 * range, model and tab replace the current one.
 */
export const useUsageView = () => {
  const [params, setParams] = useSearchParams();
  const read = useMemo(() => readUsageView(params), [params]);
  // The scope keeps its identity while the URL names the same one, so a tab,
  // model or range change does not rebuild what is computed per scope.
  const lastScope = useRef(read.scope);
  if (JSON.stringify(lastScope.current) !== JSON.stringify(read.scope)) {
    lastScope.current = read.scope;
  }
  const view = { ...read, scope: lastScope.current };
  const update = useCallback(
    (change: Partial<UsageView>) =>
      setParams((previous) => writeUsageView(previous, change), {
        replace: !("scope" in change),
      }),
    [setParams],
  );
  return [view, update] as const;
};
