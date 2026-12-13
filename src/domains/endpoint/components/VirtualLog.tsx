import { createLowlight } from "lowlight";
import { useTheme } from "next-themes";
import {
  type FC,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { FixedSizeList as List, type ListOnScrollProps } from "react-window";
import { cn } from "@/foundation/lib/utils";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { filterByTimestamp } from "../lib/log-helpers";
import "./LogViewer.css";

// Initialize lowlight
const lowlight = createLowlight();

// Register prolog language for log files (same as Ray)
import prolog from "highlight.js/lib/languages/prolog";

lowlight.register("prolog", prolog);

// Types for highlight.js AST nodes (simplified)
type HastNode = {
  type: string;
  tagName?: string;
  properties?: { className?: string[] };
  children?: HastNode[];
  value?: string;
};

// Unique key generator for React elements
const uniqueKeySelector = () => Math.random().toString(16).slice(-8);

// Convert lowlight AST to React elements with search highlighting
const value2react = (
  node: HastNode,
  key: string,
  keywords = "",
): React.ReactNode => {
  switch (node.type) {
    case "element":
      return (
        <span
          key={`${key}line${uniqueKeySelector()}`}
          className={cn(node.properties?.className?.[0] || "")}
        >
          {node.children?.map((child, i) =>
            value2react(child, `${key}-${i}`, keywords),
          )}
        </span>
      );
    case "text": {
      const value = node.value || "";
      if (keywords) {
        // Case-insensitive search
        const lowerValue = value.toLowerCase();
        const lowerKeywords = keywords.toLowerCase();

        if (lowerValue.includes(lowerKeywords)) {
          const regex = new RegExp(
            `(${keywords.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`,
            "gi",
          );
          const parts = value.split(regex);
          const result: React.ReactNode[] = [];

          for (let i = 0; i < parts.length; i++) {
            if (parts[i]) {
              if (parts[i].toLowerCase() === lowerKeywords) {
                result.push(
                  <mark
                    key={`highlight-${key}-${i}`}
                    className="bg-yellow-200 dark:bg-yellow-800/80 text-yellow-900 dark:text-yellow-100 rounded-sm font-medium"
                  >
                    {parts[i]}
                  </mark>,
                );
              } else {
                result.push(parts[i]);
              }
            }
          }
          return result;
        }
      }
      return value;
    }
    default:
      return null;
  }
};

interface VirtualLogProps {
  log: string;
  search?: string;
  reverse?: boolean;
  startTime?: string;
  endTime?: string;
  fontSize?: number;
  onScrollBottom?: () => void;
}

/**
 * VirtualLog Component (Pure rendering layer)
 *
 * A virtualized log viewer component that efficiently renders large amounts of log data.
 * Supports search highlighting, time filtering, and reverse ordering.
 */
export const VirtualLog: FC<VirtualLogProps> = ({
  log,
  search = "",
  reverse = false,
  startTime,
  endTime,
  fontSize = 12,
  onScrollBottom,
}) => {
  const { t } = useTranslation();
  // resolvedTheme resolves "system" to the actual "light"/"dark"; using the raw
  // `theme` would leave system users on the light syntax palette (unreadable on
  // the dark background).
  const { resolvedTheme } = useTheme();
  const listRef = useRef<List>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerHeight, setContainerHeight] = useState(0);

  /**
   * Tracks whether the user is currently pinned to the bottom of the log.
   * Starts true so the very first render auto-scrolls to the latest line.
   * While true, new log content (e.g. from auto-refresh) keeps following the
   * tail; once the user scrolls up to read older lines it becomes false and we
   * stop yanking them back down on every refresh.
   */
  const isAtBottomRef = useRef(true);

  /**
   * The list reports its current offset from its own mount callback, which
   * runs before the effect below has positioned it. That report is not a user
   * scroll: measuring it against the list height (still 1px until the
   * container is measured) would clear the follow-the-tail intent before the
   * first auto-scroll, leaving the view stuck on the first line.
   */
  const hasPositionedRef = useRef(false);

  /**
   * Process log lines:
   * 1. Split lines
   * 2. Filter by time window (if provided)
   * 3. Apply order (reverse?)
   */
  const processedLines = useMemo(() => {
    if (!log) return [];

    const rawLines = log.split("\n").filter((line) => line.trim());

    // Time filter using the abstracted helper function
    const filtered = rawLines.filter((line) =>
      filterByTimestamp(line, startTime, endTime),
    );

    if (reverse) filtered.reverse();

    return filtered;
  }, [log, reverse, startTime, endTime]);

  /**
   * Render a single log line with syntax highlighting and search highlighting
   */
  const renderLine = useCallback(
    ({ index, style }: { index: number; style: React.CSSProperties }) => {
      const line = processedLines[index] ?? "";
      const lineNumber = index + 1;

      // Detect log level and apply appropriate styling
      const upperLine = line.toUpperCase();
      let logLevel: string;
      if (upperLine.includes("ERROR") || upperLine.includes("FATAL"))
        logLevel = "error";
      else if (upperLine.includes("WARN")) logLevel = "warning";
      else if (upperLine.includes("INFO")) logLevel = "info";
      else if (upperLine.includes("DEBUG") || upperLine.includes("TRACE"))
        logLevel = "debug";
      else logLevel = "default";

      // Use prolog for log highlighting (same as Ray dashboard)
      const logLanguage = "prolog";

      // Apply syntax highlighting
      let highlightResult: {
        type: "root";
        children: { type: string; value?: string }[];
      };
      try {
        highlightResult = lowlight.highlight(logLanguage, line);
      } catch (_error) {
        highlightResult = {
          type: "root" as const,
          children: [{ type: "text" as const, value: line }],
        };
      }

      // Convert to React elements with search highlighting
      const result = highlightResult as { children?: HastNode[] };
      const content =
        result.children?.map((child, i) =>
          value2react(child, `${index}-${i}`, search?.trim() || ""),
        ) || [];

      // Get log level styling based on our theme system
      let levelStyles: string;
      switch (logLevel) {
        case "error":
          levelStyles = "border-l-destructive";
          break;
        case "warning":
          levelStyles = "border-l-yellow-500";
          break;
        case "info":
          levelStyles = "border-l-primary";
          break;
        case "debug":
          levelStyles = "border-l-muted-foreground";
          break;
        default:
          levelStyles = "border-l-transparent";
      }

      return (
        <div
          style={{
            ...style,
            fontSize: `${fontSize}px`,
            lineHeight: `${fontSize + 6}px`,
            minWidth: "max-content",
          }}
          className={cn(
            "group flex items-start gap-3 px-2 py-0 font-mono text-sm",
            "border-l-2 border-r border-r-transparent",
            "relative virtual-log-line",
            "whitespace-nowrap overflow-visible",
            levelStyles,
          )}
        >
          {/* Line number with Ray-style background */}
          <span className="relative z-10 text-muted-foreground text-xs select-none min-w-[3ch] text-right shrink-0 font-medium">
            {lineNumber}
          </span>

          {/* Log content with syntax highlighting */}
          <span className="relative z-10 whitespace-nowrap">{content}</span>
        </div>
      );
    },
    [processedLines, search, fontSize],
  );

  /** Calculate dimensions */
  const lineHeight = fontSize + 6; // padding included
  const listHeight = Math.max(1, containerHeight);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateHeight = () => {
      setContainerHeight(container.getBoundingClientRect().height);
    };

    updateHeight();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateHeight);
      return () => window.removeEventListener("resize", updateHeight);
    }

    const resizeObserver = new ResizeObserver(updateHeight);
    resizeObserver.observe(container);

    return () => resizeObserver.disconnect();
  }, []);

  /**
   * Handle scroll to detect when user reaches bottom/top for infinite loading
   */
  const handleScroll = (props: ListOnScrollProps) => {
    const { scrollDirection, scrollOffset, scrollUpdateWasRequested } = props;
    if (scrollUpdateWasRequested) return; // Skip programmatic scrolls
    // Ignore the list's own mount-time report; only user scrolls count.
    if (!hasPositionedRef.current) return;

    // Track whether the user is pinned to the bottom so auto-refresh only
    // follows the tail when they haven't scrolled up to read older lines.
    // The "pinned to bottom" concept only applies to normal (non-reversed)
    // order, so we only update it there. In reverse mode the latest line sits
    // at the top, so scrolling would otherwise wrongly flip this to false and
    // suppress the expected auto-scroll after switching back to normal order.
    if (!reverse) {
      const maxScrollOffset = Math.max(
        0,
        processedLines.length * lineHeight - listHeight,
      );
      isAtBottomRef.current = scrollOffset >= maxScrollOffset - lineHeight;
    }

    if (!onScrollBottom) return;

    if (!reverse) {
      // Normal order: detect bottom
      const atBottom =
        scrollOffset + listHeight >= processedLines.length * lineHeight - 10;
      if (atBottom && scrollDirection === "forward") {
        onScrollBottom();
      }
    } else {
      // Reversed order: detect top
      if (scrollOffset <= 10 && scrollDirection === "backward") {
        onScrollBottom();
      }
    }
  };

  /**
   * Auto-scroll to latest logs when in normal mode, but only while the user is
   * already following the tail. If they scrolled up to inspect earlier output,
   * preserve their position across auto-refreshes instead of jumping down.
   */
  useEffect(() => {
    if (!processedLines.length) {
      // The list unmounted (e.g. a time filter hides every line); the next
      // one reports its own mount offset again, so the latch must be armed.
      hasPositionedRef.current = false;
      return;
    }
    // Before the container is measured the list is 1px tall, and scrolling the
    // last line into it leaves a stale offset that hides a short log's head.
    if (!listRef.current || listHeight <= 1) return;

    hasPositionedRef.current = true;
    if (!reverse && isAtBottomRef.current) {
      // Scroll to bottom for latest logs
      listRef.current.scrollToItem(processedLines.length - 1, "end");
    }
  }, [processedLines.length, reverse, listHeight]);

  // Determine theme class for highlight.js
  const hlThemeClass = useMemo(() => {
    return resolvedTheme === "dark" ? "hljs-dark" : "hljs-light";
  }, [resolvedTheme]);

  // The measured container must stay mounted even while there are no lines:
  // the measurement effect runs once on mount, so unmounting the container for
  // the empty state would leave the list with a 1px height when lines arrive.
  return (
    <div
      ref={containerRef}
      className={cn("min-h-0 flex-1 virtual-log-container", hlThemeClass)}
    >
      {processedLines.length ? (
        <>
          {/* @ts-ignore - react-window type compatibility issue */}
          <List
            ref={listRef}
            height={listHeight}
            itemCount={processedLines.length}
            itemSize={lineHeight}
            width="100%"
            onScroll={handleScroll}
            className={cn("font-mono virtual-log-list", hlThemeClass)}
          >
            {renderLine}
          </List>
        </>
      ) : (
        <div className="flex h-full items-center justify-center p-8">
          <EmptyState className="w-full">
            {t("components.logViewer.noLogs")}
          </EmptyState>
        </div>
      )}
    </div>
  );
};
