import { type ReactNode, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { i18n } from "@/foundation/lib/i18n";

/** Long-running work the user may leave the page for. Ended tasks live in
 * this tab only; persisting one across reloads is the producer's job. */

export type ActivityStatus =
  | "running"
  | "waiting"
  | "paused"
  | "succeeded"
  | "failed"
  | "canceled"
  /** Waits for the user; neither in progress nor ended. */
  | "attention";

export type ActivityAction = {
  label: string;
  onSelect: () => void;
  /** Destructive actions (cancel, discard) are drawn in the serious tone. */
  destructive?: boolean;
  /** Asks before `onSelect` runs, for actions that cannot be undone. */
  confirm?: { title: string; description?: string; cancelLabel?: string };
};

export type ActivityInput = {
  /** Stable per task; upserting the same id updates it. */
  id: string;
  title: string;
  status: ActivityStatus;
  /** 0 to 100; absent while the total is unknown. */
  progress?: number;
  /** How much this task counts in the overall progress, such as its bytes. */
  weight?: number;
  /** One line under the title, such as speed and time left. */
  detail?: string;
  /** Where the task's own page or dialog is; shown as "Open". */
  href?: string;
  actions?: ActivityAction[];
  /** False while the producer shows the outcome itself, such as in its own
   * open dialog: reaching succeeded or failed then shows no toast. */
  notify?: boolean;
};

export type Activity = ActivityInput & {
  startedAt: number;
  endedAt?: number;
};

/** One row of a feed; the whole row links to `href`. */
export type ActivityFeedItem = {
  id: string;
  title: string;
  detail?: string;
  href: string;
  /** Drawn at the row's end, such as a severity badge. */
  tag?: ReactNode;
};

/** A list another part of the app keeps current, such as active alerts.
 * Facts, not tasks: not counted in progress, no toasts, never unseen. */
export type ActivityFeed = {
  title: string;
  /** All the source's items; `items` holds only the few it shows. */
  total: number;
  /** The count as a sentence, for screen readers on the trigger. */
  label: string;
  items: ActivityFeedItem[];
  more?: { label: string; href: string };
};

type ActivitySnapshot = {
  /** Feeds with items, in the order they were first set. */
  feeds: (ActivityFeed & { id: string })[];
  needsAction: Activity[];
  inProgress: Activity[];
  recent: Activity[];
  /** Ended since the center was last opened. */
  unseen: { count: number; failed: boolean };
};

type CenterState = { open: boolean; focusId: string | null };

export const RECENT_LIMIT = 20;

/** Not ended yet; a paused task is listed in progress but does not run. */
export const isActive = (status: ActivityStatus) =>
  status === "running" || status === "waiting" || status === "paused";

const isEnded = (status: ActivityStatus) =>
  status === "succeeded" || status === "failed" || status === "canceled";

const endedNewestFirst = (items: Iterable<Activity>) =>
  [...items]
    .filter((a) => isEnded(a.status))
    .sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));

/** The mean progress of the given tasks that report one, or null. Weighted
 * when every such task gives a positive `weight`. */
export function overallProgress(items: Activity[]): number | null {
  const known = items.filter((a) => a.progress !== undefined);
  if (!known.length) return null;
  const weighted = known.every((a) => (a.weight ?? 0) > 0);
  const weightOf = (a: Activity) => (weighted ? (a.weight ?? 0) : 1);
  const total = known.reduce((n, a) => n + weightOf(a), 0);
  const sum = known.reduce(
    (n, a) => n + clamp(a.progress ?? 0) * weightOf(a),
    0,
  );
  return Math.floor(sum / total);
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

type Deps = {
  now?: () => number;
  /** Called once when a task reaches succeeded or failed with `notify` on. */
  onEnded?: (item: Activity, show: () => void) => void;
};

export function createActivityStore({
  now = Date.now,
  onEnded = toastEnded,
}: Deps = {}) {
  const items = new Map<string, Activity>();
  const unseen = new Set<string>();
  const feeds = new Map<string, ActivityFeed>();
  const listeners = new Set<() => void>();
  let snapshot: ActivitySnapshot = {
    feeds: [],
    needsAction: [],
    inProgress: [],
    recent: [],
    unseen: { count: 0, failed: false },
  };
  let center: CenterState = { open: false, focusId: null };

  const emit = () => {
    const all = [...items.values()];
    const byStart = (a: Activity, b: Activity) => a.startedAt - b.startedAt;
    snapshot = {
      feeds: [...feeds]
        .filter(([, feed]) => feed.total > 0)
        .map(([id, feed]) => ({ ...feed, id })),
      needsAction: all.filter((a) => a.status === "attention").sort(byStart),
      inProgress: all.filter((a) => isActive(a.status)).sort(byStart),
      recent: endedNewestFirst(all),
      unseen: {
        count: unseen.size,
        failed: [...unseen].some((id) => items.get(id)?.status === "failed"),
      },
    };
    for (const l of listeners) l();
  };

  const trimRecent = () => {
    for (const old of endedNewestFirst(items.values()).slice(RECENT_LIMIT)) {
      items.delete(old.id);
      unseen.delete(old.id);
    }
  };

  const show = (focusId: string | null = null) => {
    center = { open: true, focusId };
    unseen.clear();
    emit();
  };

  const store = {
    upsert(input: ActivityInput) {
      const prev = items.get(input.id);
      const wasEnded = prev ? isEnded(prev.status) : false;
      const ends = !wasEnded && isEnded(input.status);
      const restarts =
        !!prev && !isActive(prev.status) && isActive(input.status);
      const item: Activity = {
        ...input,
        progress:
          input.progress === undefined ? undefined : clamp(input.progress),
        startedAt: !prev || restarts ? now() : prev.startedAt,
        endedAt: !isEnded(input.status)
          ? undefined
          : ends
            ? now()
            : (prev?.endedAt ?? now()),
      };
      items.set(item.id, item);
      if (!isEnded(item.status)) unseen.delete(item.id);
      if (ends) {
        if (!center.open) unseen.add(item.id);
        trimRecent();
      }
      emit();
      if (
        ends &&
        item.notify !== false &&
        (item.status === "succeeded" || item.status === "failed")
      ) {
        onEnded(item, () => show(item.id));
      }
    },
    remove(id: string) {
      if (!items.delete(id)) return;
      unseen.delete(id);
      emit();
    },
    /** Sets the feed `id`, or removes it with null. */
    setFeed(id: string, feed: ActivityFeed | null) {
      if (feed) feeds.set(id, feed);
      else if (!feeds.delete(id)) return;
      emit();
    },
    /** Opens the center, optionally at one task. */
    show,
    setOpen(open: boolean) {
      if (open) show();
      else {
        center = { open: false, focusId: null };
        emit();
      }
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    getCenter: () => center,
  };

  return store;
}

function toastEnded(item: Activity, show: () => void) {
  const notify = item.status === "succeeded" ? toast.success : toast.error;
  notify(item.title, {
    id: `activity:${item.id}`,
    description: item.detail ?? i18n.t(`activity.status.${item.status}`),
    action: { label: i18n.t("activity.view"), onClick: show },
  });
}

export type ActivityStore = ReturnType<typeof createActivityStore>;

/** The tab's activity store. */
export const activity = createActivityStore();

export const useActivities = (
  store: ActivityStore = activity,
): ActivitySnapshot => useSyncExternalStore(store.subscribe, store.getSnapshot);

export const useActivityCenter = (
  store: ActivityStore = activity,
): CenterState => useSyncExternalStore(store.subscribe, store.getCenter);
