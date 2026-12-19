import {
  registryHref,
  uploadTag,
} from "@/domains/model-registry/lib/model-upload";
import { translate as t } from "@/domains/model-registry/lib/model-upload-activity";
import {
  heldSessions,
  rememberedUploadsIn,
  subscribeRecords,
  subscribeTasks,
} from "@/domains/model-registry/lib/model-upload-store";
import { type ActivityStore, activity } from "@/foundation/lib/activity";

/** Lists unfinished uploads under "Needs action". Continuing one needs the
 * folder chosen again, so the item only links to the registry page. */

const unfinishedActivityId = (sessionId: string) =>
  `model-upload-unfinished:${sessionId}`;

type Deps = {
  store?: ActivityStore;
  /** The sessions a task of this tab holds, which are not listed. */
  held?: () => ReadonlySet<string>;
};

/** Keeps the items for `workspace` (every workspace when null) up to date
 * until the returned function is called, which also removes them. */
export function reportUnfinishedUploads(
  workspace: string | null,
  { store = activity, held = heldSessions }: Deps = {},
): () => void {
  let listed = new Set<string>();

  const sync = () => {
    const skip = held();
    const next = rememberedUploadsIn(workspace).filter(
      ({ upload }) => !skip.has(upload.id),
    );
    const ids = new Set(
      next.map(({ upload }) => unfinishedActivityId(upload.id)),
    );
    for (const id of listed) if (!ids.has(id)) store.remove(id);
    for (const { target, upload } of next) {
      const id = unfinishedActivityId(upload.id);
      if (listed.has(id)) continue;
      store.upsert({
        id,
        title: t("model_registries.upload.activityTitle", {
          tag: uploadTag(upload),
        }),
        status: "attention",
        detail: t("model_registries.upload.unfinished.activityDetail", {
          registry: target.registry,
        }),
        href: registryHref(target),
      });
    }
    listed = ids;
  };

  sync();
  const offRecords = subscribeRecords(sync);
  const offTasks = subscribeTasks(sync);

  return () => {
    offRecords();
    offTasks();
    for (const id of listed) store.remove(id);
  };
}
