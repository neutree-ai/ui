import { useMemo, useState } from "react";
import { recordChanged } from "./record-changed";
import { useSeedOnce } from "./use-seed-once";

/** Query options of a record being edited: coming back to the tab is when
 * someone else's change matters. */
export const editedRecordQueryOptions = { refetchOnWindowFocus: true };

/**
 * Copies the record an edit page opens into the page's own state once, through
 * `seed`, and from then on only reports that the server's copy has moved on.
 *
 * `written` is true from the moment a save succeeds: the record then differs
 * because of this page, which is not worth a notice.
 */
export function useEditedRecord<T extends object>({
  query,
  record,
  written,
  seed,
}: {
  query: { isFetchedAfterMount: boolean } | undefined;
  record: T | undefined;
  written: boolean;
  seed: (record: T) => void;
}) {
  const [opened, setOpened] = useState<T>();

  useSeedOnce(query, Boolean(record), () => {
    if (!record) return;
    setOpened(record);
    seed(record);
  });

  const recordUpdated = useMemo(
    () =>
      opened !== undefined &&
      record !== undefined &&
      opened !== record &&
      !written &&
      recordChanged(opened, record),
    [opened, record, written],
  );

  return { seeded: opened !== undefined, recordUpdated };
}
