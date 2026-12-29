import type { UpstreamSpec } from "../types";
import { resolveUpstreamProtocols } from "./upstream-protocols";

export function externalProbe(entry: UpstreamSpec) {
  return {
    upstream: {
      url: entry.upstream?.url?.trim() ?? "",
      supported_protocols: resolveUpstreamProtocols(
        entry.upstream?.supported_protocols,
      ),
    },
    auth: {
      type: entry.auth?.type || "bearer",
      credential: entry.auth?.credential ?? "",
    },
  };
}

export function getUpstreamModelRequest(
  upstream: UpstreamSpec | undefined,
  workspace: string,
  saved?: { name: string; url: string },
) {
  if (upstream?.endpoint_ref) {
    return { endpoint_ref: upstream.endpoint_ref, workspace };
  }
  if (!upstream) return undefined;
  const probe = externalProbe(upstream);
  if (!probe.upstream.url) return undefined;
  return {
    ...probe,
    workspace,
    ...(saved ? { name: saved.name, stored_upstream_url: saved.url } : {}),
  };
}
