import {
  type BaseRecord,
  flattenObjectKeys,
  type GetOneResponse,
  type HttpError,
} from "@refinedev/core";
import {
  type UseFormProps,
  type UseFormReturnType,
  // biome-ignore lint/style/noRestrictedImports: this is the wrapper itself
  useForm,
} from "@refinedev/react-hook-form";
import { type FieldValues, get } from "react-hook-form";
import { useEditedRecord } from "./use-edited-record";

/** A loaded record kept away from `data`, where Refine's `useForm` looks for it. */
type HeldResponse<T> = { data: undefined; record: T };

/**
 * Refine's `useForm` for a resource's create and edit forms.
 *
 * Refine writes the record into the form on every change of the query's data,
 * so a background refetch would replace what the user has typed. Here the
 * record reaches the form once, from the first fetch of this visit, and the
 * fields belong to the user afterwards. `refineCore.recordUpdated` tells that
 * the server's copy has changed since; `ResourceForm` shows it.
 *
 * `refineCore.query.data` keeps following the server, for what a form reads
 * from the record without editing it. It is absent until the first fetch of
 * this visit has answered.
 */
export function useResourceForm<T extends BaseRecord = BaseRecord>({
  refineCoreProps,
  ...options
}: UseFormProps<T> = {}) {
  const select = refineCoreProps?.queryOptions?.select;
  const form = useForm<T>({
    ...options,
    refineCoreProps: {
      ...refineCoreProps,
      queryOptions: {
        // Coming back to the tab is when someone else's change matters.
        refetchOnWindowFocus: true,
        ...refineCoreProps?.queryOptions,
        select: (response: GetOneResponse<T>) => {
          const held: HeldResponse<T> = {
            data: undefined,
            record: (select?.(response) ?? response).data,
          };
          return held as unknown as GetOneResponse<T>;
        },
      },
    },
  });

  const { query, mutation } = form.refineCore;
  const record = (query?.data as unknown as HeldResponse<T> | undefined)
    ?.record;

  const { seeded, recordUpdated } = useEditedRecord<T>({
    query,
    record,
    written: mutation.isSuccess,
    seed: (opened) => {
      // Parents come after their children, so whole objects are written too
      // and keys the form has no field for are kept for the save.
      for (const path of Object.keys(flattenObjectKeys(form.getValues()))) {
        const value = get(opened, path);
        if (value !== undefined) form.setValue(path, value);
      }
    },
  });

  const fetched = query?.isFetchedAfterMount;
  const shown = query && {
    ...query,
    data: fetched && record ? { data: record } : undefined,
    isLoading: query.isLoading || !fetched,
  };
  // Once the form is filled, a refetch has nothing to wait for.
  const formLoading = seeded ? mutation.isLoading : form.refineCore.formLoading;

  return {
    ...form,
    refineCore: {
      ...form.refineCore,
      formLoading,
      recordUpdated,
      query: shown,
      queryResult: shown,
    },
  } as ResourceFormReturn<T>;
}

type ResourceFormReturn<T extends BaseRecord = BaseRecord> = UseFormReturnType<
  T,
  HttpError,
  FieldValues
> & {
  refineCore: { recordUpdated: boolean };
};
