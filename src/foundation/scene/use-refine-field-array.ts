import {
  type FieldArray,
  type FieldArrayPath,
  type FieldValues,
  type UseFieldArrayProps,
  type UseFieldArrayReturn,
  // biome-ignore lint/style/noRestrictedImports: this is the wrapper itself
  useFieldArray,
} from "react-hook-form";
import { useSeedOnce } from "./use-seed-once";

/**
 * Drop-in replacement for `useFieldArray` that automatically syncs with
 * Refine's query data in edit mode.
 *
 * `useResourceForm` writes only the paths the form already holds. This hook
 * fills the array from the record itself, whether or not it has a default.
 *
 * Seeds once per visit, like the rest of the form; see `useSeedOnce`.
 */
export function useRefineFieldArray<
  TFieldValues extends FieldValues = FieldValues,
  TFieldArrayName extends
    FieldArrayPath<TFieldValues> = FieldArrayPath<TFieldValues>,
  TKeyName extends string = "id",
>(
  props: UseFieldArrayProps<TFieldValues, TFieldArrayName, TKeyName> & {
    /** Pass the `form` object returned by `useResourceForm`. Optional for create-only forms. */
    refineForm?: {
      refineCore: {
        query?: {
          data?: { data?: Record<string, unknown> };
          isFetchedAfterMount: boolean;
        };
      };
    };
  },
): UseFieldArrayReturn<TFieldValues, TFieldArrayName, TKeyName> {
  const { refineForm, ...fieldArrayProps } = props;
  const result = useFieldArray<TFieldValues, TFieldArrayName, TKeyName>(
    fieldArrayProps,
  );

  const query = refineForm?.refineCore?.query;
  const queryData = query?.data?.data;

  useSeedOnce(query, Boolean(queryData), () => {
    const arr = fieldArrayProps.name
      .split(".")
      .reduce<unknown>(
        (obj, key) => (obj as Record<string, unknown>)?.[key],
        queryData,
      );
    if (Array.isArray(arr) && arr.length > 0) {
      result.replace(arr as FieldArray<TFieldValues, TFieldArrayName>[]);
    }
  });

  return result;
}
