import type { ReactNode } from "react";
import { EndpointPauseProvider } from "@/domains/endpoint/components/EndpointPauseAction";
import { EndpointSaveAsCatalogProvider } from "@/domains/endpoint/components/EndpointSaveAsCatalogAction";

/** Mounts the dialogs that endpoint menu actions open. Wrap the list and show
 * pages with this. */
export function EndpointActionProviders({ children }: { children: ReactNode }) {
  return (
    <EndpointPauseProvider>
      <EndpointSaveAsCatalogProvider>{children}</EndpointSaveAsCatalogProvider>
    </EndpointPauseProvider>
  );
}
