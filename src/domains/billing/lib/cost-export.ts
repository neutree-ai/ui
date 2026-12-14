import {
  COST_EXPORT_URL,
  type CostQuery,
  costSearch,
} from "@/domains/billing/lib/cost-query";
import { filenameFromDisposition } from "@/foundation/ai-traces/ai-traces";
import { clientPostgrest, REST_URL } from "@/foundation/lib/api";

// The session token the data provider sends, as the access log export does:
// a plain link would carry no Authorization header.
const authHeaders = (): Record<string, string> => {
  const auth = clientPostgrest.headers.Authorization;
  return typeof auth === "string" && auth ? { Authorization: auth } : {};
};

/** A refused export, with the server's code for the error mapping. */
const exportError = async (res: Response) => {
  let body: { code?: unknown; message?: unknown } = {};
  try {
    body = await res.json();
  } catch {
    // not JSON
  }
  const message =
    typeof body.message === "string" && body.message
      ? body.message
      : `${res.status} ${res.statusText}`;
  return Object.assign(new Error(message), {
    code: typeof body.code === "string" ? body.code : undefined,
    statusCode: res.status,
  });
};

/** GET /billing/cost/export: the detail of `query` as CSV. */
export const fetchCostExport = async (
  query: CostQuery,
): Promise<{ blob: Blob; filename: string }> => {
  const res = await fetch(
    `${REST_URL}${COST_EXPORT_URL}?${costSearch(query)}`,
    {
      headers: authHeaders(),
    },
  );
  if (!res.ok) throw await exportError(res);
  const filename =
    filenameFromDisposition(res.headers.get("Content-Disposition")) ??
    `cost-${query.from}-${query.to}.csv`;
  return { blob: await res.blob(), filename };
};

export const saveBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
