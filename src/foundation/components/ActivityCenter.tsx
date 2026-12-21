import {
  Activity as ActivityIcon,
  Ban,
  CheckCircle2,
  CircleAlert,
  Clock,
  type LucideIcon,
  Pause,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Link } from "@/foundation/components/Link";
import {
  type Activity,
  type ActivityAction,
  type ActivityFeed,
  type ActivityStore,
  activity,
  isActive,
  overallProgress,
  useActivities,
  useActivityCenter,
} from "@/foundation/lib/activity";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { ConfirmDialog } from "@/foundation/scene/ConfirmDialog";

/** A progress ring; `value` null draws the track only. */
const Ring = ({
  value,
  size = 16,
  className,
}: {
  value: number | null;
  size?: number;
  className?: string;
}) => {
  const stroke = 2;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={cn("-rotate-90 shrink-0", className)}
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        strokeWidth={stroke}
        className="stroke-current opacity-20"
      />
      {value !== null ? (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - value / 100)}
          className="stroke-current [transition:stroke-dashoffset_var(--nt-motion-medium)]"
        />
      ) : null}
    </svg>
  );
};

const STATUS_LOOK: Record<
  Activity["status"],
  { Icon: LucideIcon | null; tone: string }
> = {
  // Running draws a progress ring instead of an icon.
  running: { Icon: null, tone: "text-[var(--nt-text-colorful-outstanding)]" },
  waiting: { Icon: Clock, tone: "text-[var(--nt-text-colorful-notice)]" },
  paused: { Icon: Pause, tone: "text-[var(--nt-text-neutral-tertiary)]" },
  succeeded: {
    Icon: CheckCircle2,
    tone: "text-[var(--nt-text-colorful-positive)]",
  },
  failed: { Icon: XCircle, tone: "text-[var(--nt-text-colorful-serious)]" },
  canceled: { Icon: Ban, tone: "text-[var(--nt-text-neutral-tertiary)]" },
  attention: {
    Icon: CircleAlert,
    tone: "text-[var(--nt-text-colorful-notice)]",
  },
};

const StatusIcon = ({ item }: { item: Activity }) => {
  const { Icon, tone } = STATUS_LOOK[item.status];

  return Icon ? (
    <Icon className={cn("h-4 w-4 shrink-0", tone)} />
  ) : (
    <Ring value={item.progress ?? null} className={tone} />
  );
};

const DOT_FILL = {
  failed: "bg-[var(--nt-fill-serious-base)]",
  attention: "bg-[var(--nt-fill-notice-base)]",
  ended: "bg-[var(--nt-fill-positive-base)]",
};

const Item = ({
  item,
  focused,
  onLeave,
  onAction,
}: {
  item: Activity;
  focused: boolean;
  onLeave: () => void;
  onAction: (action: ActivityAction) => void;
}) => {
  const { t } = useTranslation();
  const ref = useRef<HTMLLIElement>(null);
  const active = isActive(item.status);

  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: "nearest" });
  }, [focused]);

  return (
    <li
      ref={ref}
      aria-current={focused || undefined}
      className={cn(
        "flex gap-3 px-4 py-2.5 [transition:background-color_var(--nt-motion-medium)]",
        focused && "bg-[var(--nt-fill-outstanding-thin)]",
      )}
      data-testid={`activity-${item.id}`}
    >
      <span className="mt-0.5">
        <StatusIcon item={item} />
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <span
            className="truncate text-sm font-medium text-[var(--nt-text-neutral-primary)]"
            title={item.title}
          >
            {item.title}
          </span>
          {item.status !== "attention" ? (
            <span
              className={cn(
                "shrink-0 text-xs tabular-nums",
                STATUS_LOOK[item.status].tone,
              )}
            >
              {item.status === "running" && item.progress !== undefined
                ? `${Math.floor(item.progress)}%`
                : t(`activity.status.${item.status}`)}
            </span>
          ) : null}
        </div>
        {active && item.progress !== undefined ? (
          <Progress
            className={cn(
              "h-1",
              item.status === "paused" &&
                "bg-[var(--nt-fill-neutral-opaque-2)] [&>div]:bg-[var(--nt-text-neutral-quaternary)]",
            )}
            value={item.progress}
          />
        ) : null}
        {item.detail ? (
          <p className="break-words text-xs text-[var(--nt-text-neutral-secondary)]">
            {item.detail}
          </p>
        ) : null}
        {item.href || item.actions?.length ? (
          <div className="-ml-2 flex flex-wrap gap-1">
            {item.href ? (
              <Button
                asChild
                size="sm"
                variant="ghost"
                className="text-xs text-[var(--nt-text-colorful-outstanding)]"
              >
                <Link href={item.href} onClick={onLeave}>
                  {t("activity.open")}
                </Link>
              </Button>
            ) : null}
            {item.actions?.map((action) => (
              <Button
                key={action.label}
                size="sm"
                variant="ghost"
                className={cn(
                  "text-xs",
                  action.destructive &&
                    "text-[var(--nt-text-colorful-serious)] hover:text-[var(--nt-text-colorful-serious)]",
                )}
                onClick={() => onAction(action)}
              >
                {action.label}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
    </li>
  );
};

const Group = ({
  title,
  items,
  focusId,
  onLeave,
  onAction,
}: {
  title: string;
  items: Activity[];
  focusId: string | null;
  onLeave: () => void;
  onAction: (action: ActivityAction) => void;
}) =>
  items.length ? (
    <section aria-label={title}>
      <h3 className={GROUP_TITLE}>
        <span>{title}</span>
        <span className="tabular-nums">{items.length}</span>
      </h3>
      <ul className="divide-y divide-[var(--nt-stroke-neutral-trans-2)]">
        {items.map((item) => (
          <Item
            key={item.id}
            item={item}
            focused={item.id === focusId}
            onLeave={onLeave}
            onAction={onAction}
          />
        ))}
      </ul>
    </section>
  ) : null;

const GROUP_TITLE =
  "sticky top-0 z-10 flex items-center justify-between bg-[var(--nt-fill-neutral-opaque-1)] px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--nt-text-neutral-tertiary)]";

const FeedGroup = ({
  feed,
  onLeave,
}: {
  feed: ActivityFeed & { id: string };
  onLeave: () => void;
}) => (
  <section aria-label={feed.title} data-testid={`activity-feed-${feed.id}`}>
    <h3 className={GROUP_TITLE}>
      <span>{feed.title}</span>
      <span className="tabular-nums">{feed.total}</span>
    </h3>
    <ul className="divide-y divide-[var(--nt-stroke-neutral-trans-2)]">
      {feed.items.map((item) => (
        <li key={item.id}>
          <Link
            href={item.href}
            onClick={onLeave}
            className="flex flex-col gap-1 px-4 py-2.5 hover:bg-[var(--nt-fill-neutral-opaque-1)]"
            data-testid="activity-feed-item"
          >
            <span className="flex items-start justify-between gap-3">
              <span
                className="line-clamp-2 break-words text-sm font-medium text-[var(--nt-text-neutral-primary)]"
                title={item.title}
              >
                {item.title}
              </span>
              {item.tag ? <span className="shrink-0">{item.tag}</span> : null}
            </span>
            {item.detail ? (
              <span className="truncate text-xs text-[var(--nt-text-neutral-secondary)]">
                {item.detail}
              </span>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
    {feed.more ? (
      <div className="border-t border-[var(--nt-stroke-neutral-trans-2)] px-2 py-1">
        <Button
          asChild
          size="sm"
          variant="ghost"
          className="text-xs text-[var(--nt-text-colorful-outstanding)]"
        >
          <Link href={feed.more.href} onClick={onLeave}>
            {feed.more.label}
          </Link>
        </Button>
      </div>
    ) : null}
  </section>
);

const MAX_COUNT = 99;

/** The top bar's activity center: a quiet icon when idle, a progress pill
 * while tasks run, and a popover listing them. */
export const ActivityCenter = ({
  store = activity,
}: {
  store?: ActivityStore;
}) => {
  const { t } = useTranslation();
  const { feeds, needsAction, inProgress, recent, unseen } =
    useActivities(store);
  const { open, focusId } = useActivityCenter(store);
  const running = inProgress.filter((a) => a.status !== "paused").length;
  const paused = inProgress.length - running;
  const busy = inProgress.length > 0;
  // Paused tasks still count toward the ring, so pausing one does not make
  // the overall progress jump.
  const progress = overallProgress(inProgress);
  const count = feeds.reduce((n, feed) => n + feed.total, 0);
  // A feed's count shows even while tasks run and replaces the dot, whose
  // events the open center lists too. A failure outranks waiting work, which
  // outranks a plain finish: waiting work stays until handled, while unseen
  // ends clear on opening.
  const dot =
    busy || count
      ? null
      : unseen.failed
        ? "failed"
        : needsAction.length
          ? "attention"
          : unseen.count
            ? "ended"
            : null;
  const taskLabel = running
    ? t("activity.runningLabel", { count: running })
    : paused
      ? t("activity.pausedLabel", { count: paused })
      : needsAction.length
        ? t("activity.needsActionLabel", { count: needsAction.length })
        : t("activity.title");
  const close = () => store.setOpen(false);
  const [confirming, setConfirming] = useState<ActivityAction | null>(null);
  const runAction = (action: ActivityAction) =>
    action.confirm ? setConfirming(action) : action.onSelect();

  return (
    <>
      <Popover open={open} onOpenChange={store.setOpen}>
        <span className="relative inline-flex">
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              aria-label={[taskLabel, ...feeds.map((feed) => feed.label)].join(
                ", ",
              )}
              className={cn(
                "relative h-8 gap-0 overflow-hidden rounded-full border px-[7px] [transition:background-color_var(--nt-motion-medium),border-color_var(--nt-motion-medium),color_var(--nt-motion-medium),padding_var(--nt-motion-medium)]",
                running
                  ? "border-[var(--nt-stroke-outstanding-light)] bg-[var(--nt-fill-outstanding-thin)] pl-2 pr-3 text-[var(--nt-text-colorful-outstanding)] hover:bg-[var(--nt-fill-outstanding-light)] hover:text-[var(--nt-text-colorful-outstanding)]"
                  : busy
                    ? "border-[var(--nt-stroke-neutral-trans-2)] bg-[var(--nt-fill-neutral-opaque-1)] pl-2 pr-3 text-[var(--nt-text-neutral-secondary)] hover:bg-[var(--nt-fill-neutral-opaque-2)] hover:text-[var(--nt-text-neutral-primary)]"
                    : "border-transparent",
              )}
              data-testid="activity-center"
            >
              {running ? (
                <Ring value={progress} />
              ) : busy ? (
                <Pause data-testid="activity-paused" />
              ) : (
                <ActivityIcon className="text-[var(--nt-text-neutral-secondary)]" />
              )}
              <span
                className={cn(
                  "overflow-hidden whitespace-nowrap text-xs font-medium tabular-nums [transition:max-width_var(--nt-motion-medium),opacity_var(--nt-motion-medium),margin_var(--nt-motion-medium)]",
                  busy
                    ? "ml-1.5 max-w-[8rem] opacity-100"
                    : "max-w-0 opacity-0",
                )}
              >
                {running
                  ? t("activity.running", { count: running })
                  : paused
                    ? t("activity.paused", { count: paused })
                    : null}
              </span>
              {dot ? (
                <span
                  className={cn(
                    "absolute right-1 top-1 h-2 w-2 rounded-full ring-2 ring-[var(--nt-pagebackground-primary)]",
                    DOT_FILL[dot],
                  )}
                  data-testid={
                    dot === "attention"
                      ? "activity-needs-action"
                      : "activity-unseen"
                  }
                />
              ) : null}
            </Button>
          </PopoverTrigger>
          {count ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--nt-fill-serious-base)] px-1 text-[10px] font-semibold tabular-nums leading-none text-[var(--nt-text-neutral-ontint)] ring-2 ring-[var(--nt-pagebackground-primary)]"
              data-testid="activity-count"
              data-count={count}
            >
              {count > MAX_COUNT ? `${MAX_COUNT}+` : count}
            </span>
          ) : null}
        </span>
        <PopoverContent
          align="end"
          sideOffset={8}
          className="w-[22rem] overflow-hidden p-0"
          tabIndex={-1}
          // Focus the panel, not its first action, so opening shows no ring.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          data-testid="activity-center-panel"
        >
          <div className="px-4 py-3">
            <span className="text-sm font-semibold text-[var(--nt-text-neutral-primary)]">
              {t("activity.title")}
            </span>
          </div>
          {feeds.length || needsAction.length || busy || recent.length ? (
            <div className="max-h-[min(32rem,70vh)] overflow-y-auto border-t border-[var(--nt-stroke-neutral-trans-2)]">
              {feeds.map((feed) => (
                <FeedGroup key={feed.id} feed={feed} onLeave={close} />
              ))}
              {(
                [
                  [t("activity.needsAction"), needsAction],
                  [t("activity.inProgress"), inProgress],
                  [t("activity.recent"), recent],
                ] as const
              ).map(([title, items]) => (
                <Group
                  key={title}
                  title={title}
                  items={items}
                  focusId={focusId}
                  onLeave={close}
                  onAction={runAction}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 border-t border-[var(--nt-stroke-neutral-trans-2)] px-6 py-8 text-center">
              <ActivityIcon className="h-5 w-5 text-[var(--nt-text-neutral-quaternary)]" />
              <p className="text-sm text-[var(--nt-text-neutral-secondary)]">
                {t("activity.empty")}
              </p>
            </div>
          )}
        </PopoverContent>
      </Popover>
      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
        title={confirming?.confirm?.title}
        description={confirming?.confirm?.description ?? ""}
        okText={confirming?.label}
        cancelText={confirming?.confirm?.cancelLabel ?? t("buttons.cancel")}
        okTestId="activity-confirm"
        onConfirm={() => confirming?.onSelect()}
      />
    </>
  );
};
