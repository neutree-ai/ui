import { hashQueryKey } from "@tanstack/react-query";

type StoredRecord = {
  status?: unknown;
  metadata?: unknown;
};

/** What a person can edit: controllers rewrite the status and bump the update time on their own. */
function editablePart({ status: _status, metadata, ...rest }: StoredRecord) {
  const { update_timestamp: _updated, ...ownMetadata } = (metadata ??
    {}) as Record<string, unknown>;
  return { ...rest, metadata: ownMetadata };
}

/** Whether `latest` differs from `opened` in more than what controllers keep rewriting. */
export const recordChanged = (opened: StoredRecord, latest: StoredRecord) =>
  hashQueryKey([editablePart(opened)]) !== hashQueryKey([editablePart(latest)]);
