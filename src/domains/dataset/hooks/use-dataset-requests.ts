import { useCustom } from "@refinedev/core";
import { isPermissionDenied } from "@/foundation/scene/api-error-code";
import { requestsUrl, requestUrl } from "../lib/requests";
import type {
  Dataset,
  DatasetRequest,
  DatasetRequestDetail,
  DatasetRequestPage,
} from "../types";

/**
 * A ready dataset never changes, so what was read stays valid. Its ID is part of
 * the query key (through `meta`): a new dataset can reuse the name of a deleted one.
 */
const QUERY = {
  staleTime: Number.POSITIVE_INFINITY,
  // A refusal does not go away by asking again.
  retry: (failures: number, error: unknown) =>
    failures < 3 && !isPermissionDenied(error),
};

/** One page of a ready dataset's requests; `page` is 1-based. */
export const useDatasetRequests = (
  dataset: Dataset,
  page: number,
  pageSize: number,
) => {
  const offset = (page - 1) * pageSize;
  const { data, error, isLoading } = useCustom<DatasetRequestPage>({
    url: `${requestsUrl(dataset)}?offset=${offset}&limit=${pageSize}`,
    method: "get",
    meta: { datasetId: dataset.id },
    queryOptions: { ...QUERY, keepPreviousData: true },
    errorNotification: false,
  });
  return {
    page: data?.data,
    error,
    isForbidden: isPermissionDenied(error),
    isLoading,
  };
};

/** One request with its complete text; nothing is read for null. */
export const useDatasetRequest = (
  dataset: Dataset,
  request: DatasetRequest | null,
) => {
  const { data, error, isLoading } = useCustom<DatasetRequestDetail>({
    url: requestUrl(dataset, request),
    method: "get",
    meta: { datasetId: dataset.id },
    queryOptions: { ...QUERY, enabled: request !== null },
    errorNotification: false,
  });
  return { request: data?.data, error, isLoading };
};
