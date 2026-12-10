import type { UpstreamProtocol, UpstreamSpec } from "../types";
import { normalizeUpstreamProtocols } from "./upstream-protocols";

export function buildExternalConnectivityRequest(input: {
  url: string;
  credential?: string;
  protocols?: readonly UpstreamProtocol[] | null;
  name?: string;
  workspace?: string;
  stored_upstream_url?: string;
}) {
  return {
    upstream: {
      url: input.url,
      supported_protocols: normalizeUpstreamProtocols(input.protocols),
    },
    auth: { type: "bearer", credential: input.credential ?? "" },
    ...(input.name ? { name: input.name } : {}),
    ...(input.workspace ? { workspace: input.workspace } : {}),
    ...(input.stored_upstream_url
      ? { stored_upstream_url: input.stored_upstream_url }
      : {}),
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
  const url = upstream?.upstream?.url?.trim();
  if (!url) return undefined;
  return buildExternalConnectivityRequest({
    url,
    credential: upstream?.auth?.credential,
    protocols: upstream?.upstream?.supported_protocols,
    workspace,
    ...(saved ? { name: saved.name, stored_upstream_url: saved.url } : {}),
  });
}
