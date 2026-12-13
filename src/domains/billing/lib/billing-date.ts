import dayjs from "dayjs";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day written as YYYY-MM-DD. */
export const isValidDate = (value: string): boolean => {
  if (!DATE_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
};

export const addDays = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

/** The browser's local day: only a fallback until the server's today loads. */
export const localToday = (now: Date = new Date()): string =>
  dayjs(now).format("YYYY-MM-DD");

/**
 * The server's today (api.billing_today, the ledger's day and the earliest
 * date a later version may take), or `fallback` while it is missing or malformed.
 */
export const resolveToday = (server: unknown, fallback: string): string =>
  typeof server === "string" && isValidDate(server) ? server : fallback;
