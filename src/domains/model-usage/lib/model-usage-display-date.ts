/** A usage day (YYYY-MM-DD) as M/D; any other text unchanged. */
export function formatTick(date: string): string {
  // empty-value-ok: hyphen is the ISO date delimiter
  const parts = date.split("-");
  return parts.length === 3 ? `${Number(parts[1])}/${Number(parts[2])}` : date;
}
