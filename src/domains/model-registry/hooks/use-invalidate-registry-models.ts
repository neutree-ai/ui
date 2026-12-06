import { useInvalidate } from "@refinedev/core";
import { useQueryClient } from "@tanstack/react-query";

/** Refetches a registry's models listing and its registry row together. */
export const useInvalidateRegistryModels = () => {
  const queryClient = useQueryClient();
  // Refine owns the key shape for its own resources; let it do that half.
  const invalidate = useInvalidate();

  return (workspace: string, registry: string) => {
    queryClient.invalidateQueries({
      queryKey: ["registry-models", workspace, registry],
    });
    invalidate({
      resource: "model_registries",
      invalidates: ["list", "detail"],
      id: registry,
    });
  };
};
