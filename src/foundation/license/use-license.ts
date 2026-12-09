import { useCustom, useCustomMutation } from "@refinedev/core";
import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { License } from "@/foundation/types/license";
import { MAX_UNLIMITED } from "@/foundation/types/license";
import { isExpiredSubscription } from "./subscription-expiry";

export const useLicense = (refetchInterval: number | false = false) => {
  const { t } = useTranslation();

  const {
    data: licenseData,
    refetch,
    isLoading,
    error,
  } = useCustom<License>({
    url: "/license",
    method: "get",
    queryOptions: {
      retry: false,
      refetchInterval,
    },
    errorNotification: false,
  });

  const { mutate: updateLicense, isLoading: isUpdating } = useCustomMutation();
  const updateInFlight = useRef(false);

  const licenseNotAvailable = error?.statusCode === 404;

  const license = licenseData?.data;

  const supportMultiWorkspace = useMemo(() => {
    const workspaceLimit = license?.status?.usage?.Workspace?.limit;

    if (workspaceLimit === undefined) {
      return false;
    }

    return workspaceLimit > 1 || workspaceLimit === MAX_UNLIMITED;
  }, [license?.status?.usage?.Workspace?.limit]);

  const handleUpdateLicense = (
    code: string,
    options?: {
      onSuccess?: () => void;
      onError?: (error: any) => void;
    },
  ) => {
    if (updateInFlight.current) return;

    if (!code.trim()) {
      toast.error(t("license.errors.emptyCode"));
      return;
    }

    // Mutation loading reaches the button asynchronously; lock the entry now.
    updateInFlight.current = true;
    updateLicense(
      {
        url: "/license",
        method: "patch",
        errorNotification: false,
        values: {
          code,
        },
      },
      {
        onSettled: () => {
          updateInFlight.current = false;
        },
        onSuccess: () => {
          toast.success(t("license.success.updated"));
          refetch();
          options?.onSuccess?.();
        },
        onError: (error: any) => {
          toast.error(error?.message || t("license.errors.updateFailed"));
          options?.onError?.(error);
        },
      },
    );
  };

  return {
    license,
    isLoading,
    isUpdating,
    error,
    refetch,
    updateLicense: handleUpdateLicense,
    supportMultiWorkspace,
    licenseNotAvailable,
    isExpiredSubscription: isExpiredSubscription(license?.status),
  };
};
