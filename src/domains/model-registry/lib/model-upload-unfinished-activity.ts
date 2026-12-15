import {
  heldSessions,
  rememberedUploadsIn,
  STORAGE_PREFIX,
  subscribeRecords,
  subscribeTasks,
} from "@/domains/model-registry/lib/model-upload-store";
import {
  type ActivityInput,
  type ActivityStore,
  activity,
} from "@/foundation/lib/activity";
import { i18n } from "@/foundation/lib/i18n";

/**
 * Lists the uploads this browser left unfinished in the activity center's
 * "Needs action" group. Continuing one needs the folder chosen again, so the
 * item only links to the registry page, whose banner offers Continue and
 * Discard. Reads localStorage only: a session the server no longer has is
 * dropped when its registry page is opened.
 */

const t = (key: string, options?: Record<string, unknown>) =>
  i18n.t(key, options) as string;

const unfinishedActivityId = (sessionId: string) =>
  `model-upload-unfinished:${sessionId}`;

/** The items for `workspace` (every workspace when null), without the
 * sessions a task of this tab holds. */
function unfinishedUploadActivities(workspace: string | null): ActivityInput[] {
  const held = heldSessions();
  return rememberedUploadsIn(workspace)
    .filter(({ upload }) => !held.has(upload.id))
    .map(({ target, upload }) => ({
      id: unfinishedActivityId(upload.id),
      kind: "model-upload-unfinished",
      title: t("model_registries.upload.activityTitle", {
        tag: `${upload.name}:${upload.version}`,
      }),
      status: "attention",
      detail: t("model_registries.upload.unfinished.activityDetail", {
        registry: target.registry,
      }),
      href: `/${encodeURIComponent(target.workspace)}/model-registries/show/${encodeURIComponent(target.registry)}`,
    }));
}

/** Keeps the items up to date until the returned function is called, which
 * also removes them. */
export function reportUnfinishedUploads(
  workspace: string | null,
  { store = activity }: { store?: ActivityStore } = {},
): () => void {
  let listed = new Set<string>();

  const sync = () => {
    const next = unfinishedUploadActivities(workspace);
    const ids = new Set(next.map((a) => a.id));
    for (const id of listed) if (!ids.has(id)) store.remove(id);
    for (const item of next) store.upsert(item);
    listed = ids;
  };

  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith(STORAGE_PREFIX)) sync();
  };

  sync();
  const offRecords = subscribeRecords(sync);
  const offTasks = subscribeTasks(sync);
  window.addEventListener("storage", onStorage);

  return () => {
    offRecords();
    offTasks();
    window.removeEventListener("storage", onStorage);
    for (const id of listed) store.remove(id);
  };
}
