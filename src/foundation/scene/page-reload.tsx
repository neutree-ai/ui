import { useResourceParams } from "@refinedev/core";
import {
  createContext,
  Fragment,
  type PropsWithChildren,
  useCallback,
  useContext,
  useState,
} from "react";
import { useLocation } from "react-router-dom";

const PageReloadContext = createContext<() => void>(() => {});

/**
 * Lets the page inside start over: `usePageReload()` mounts it again, which
 * drops all of its local state and fetches its data anew.
 *
 * An edit page also starts over when the URL moves on to another record, in
 * any workspace. The router would keep it mounted, its fields still holding
 * the previous record, and a save would write them to this one.
 */
export function PageReloadProvider({ children }: PropsWithChildren) {
  const [visit, setVisit] = useState(0);
  const { pathname } = useLocation();
  const { action } = useResourceParams();
  const edited = action === "edit" ? pathname : "";
  const reload = useCallback(() => setVisit((current) => current + 1), []);

  return (
    <PageReloadContext.Provider value={reload}>
      <Fragment key={`${visit}:${edited}`}>{children}</Fragment>
    </PageReloadContext.Provider>
  );
}

export const usePageReload = () => useContext(PageReloadContext);
