import { useIsAuthenticated } from "@refinedev/core";
import type { ReactNode } from "react";

type SessionGateProps = {
  /** Shown when nobody is signed in. */
  fallback: ReactNode;
  children: ReactNode;
};

/**
 * Shows `children` to a signed-in user and `fallback` to anyone else.
 *
 * Unlike Refine's `Authenticated`, it keeps the children mounted while a
 * signed-in user's session is checked again, as happens whenever the browser
 * comes back online, so the page does not lose what the user typed.
 */
export function SessionGate({ fallback, children }: SessionGateProps) {
  const { data, isFetching } = useIsAuthenticated();

  if (data?.authenticated) return <>{children}</>;
  // Right after login the last answer is still "signed out": wait for the new one.
  return <>{isFetching ? null : fallback}</>;
}
