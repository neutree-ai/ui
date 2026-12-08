import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import {
  createServer as createHttpServer,
  type IncomingHttpHeaders,
  request,
} from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";
import { expect, it, vi } from "vitest";

it("proxies Grafana browser HTTP and WebSocket traffic safely", async () => {
  let upstreamHost = "";
  let upgradeHeaders: IncomingHttpHeaders | undefined;
  let upgradePath: string | undefined;
  const upstream = createHttpServer((req, res) => {
    req.resume();
    if (req.headers.host !== upstreamHost) {
      res.writeHead(421).end();
      return;
    }
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ...req.headers, path: req.url }));
  });
  upstream.on("upgrade", (req, socket) => {
    upgradeHeaders = req.headers;
    upgradePath = req.url;
    const accept = createHash("sha1")
      .update(
        `${req.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`,
      )
      .digest("base64");
    socket.end(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
  });
  let cacheDir: string | undefined;
  let vite: ViteDevServer | undefined;
  try {
    await new Promise<void>((resolve) =>
      upstream.listen(0, "127.0.0.1", resolve),
    );
    upstreamHost = `127.0.0.1:${(upstream.address() as AddressInfo).port}`;
    const target = `http://${upstreamHost}`;
    const root = fileURLToPath(new URL("../../../", import.meta.url));
    cacheDir = await mkdtemp(join(tmpdir(), "grafana-vite-test-"));
    vi.stubEnv("NODE_IP", upstreamHost);
    vite = await createServer({
      root,
      configFile: join(root, "vite.config.ts"),
      cacheDir,
      server: { host: "127.0.0.1", port: 0 },
    });
    await vite.listen();
    const address = vite.httpServer?.address();
    if (!address || typeof address === "string") {
      throw new Error("Vite did not start an HTTP listener");
    }
    const origin = `http://127.0.0.1:${address.port}`;
    const queryBody = JSON.stringify({
      queries: [
        { refId: "A", datasource: { uid: "neutree-cluster" }, expr: "up" },
      ],
      from: "1700000000000",
      to: "1700000300000",
    });
    const page = await fetch(
      `${origin}/api/v1/grafana/d/neutree-overview-embed`,
    );
    expect.soft((await page.json()).origin).toBeUndefined();

    const query = await fetch(
      `${origin}/api/v1/grafana/api/ds/query?ds_type=prometheus`,
      {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: queryBody,
      },
    );
    const headers = await query.json();
    expect.soft(headers.host).toBe(upstreamHost);
    expect
      .soft(headers.path)
      .toBe("/api/v1/grafana/api/ds/query?ds_type=prometheus");
    expect.soft(headers.origin).toBe(target);
    expect.soft(headers["x-forwarded-proto"]).toBe("http");

    const untrusted = await fetch(`${origin}/api/v1/grafana/api/ds/query`, {
      method: "POST",
      headers: { Origin: target, "Content-Type": "application/json" },
      body: queryBody,
    });
    expect.soft((await untrusted.json()).origin).toBe("null");

    const auth = await fetch(`${origin}/api/v1/auth/token`, {
      method: "POST",
      headers: { Origin: origin },
    });
    expect.soft((await auth.json()).origin).toBe(origin);

    await new Promise<void>((resolve, reject) => {
      const req = request(`${origin}/api/v1/grafana/api/live/ws`, {
        headers: {
          Origin: origin,
          Connection: "Upgrade",
          Upgrade: "websocket",
          "Sec-WebSocket-Version": "13",
          "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
        },
      });
      req.on("upgrade", (_res, socket) => {
        socket.destroy();
        resolve();
      });
      req.on("response", (res) => {
        res.resume();
        reject(new Error(`WebSocket upgrade returned ${res.statusCode}`));
      });
      req.on("error", reject);
      req.setTimeout(3000, () =>
        req.destroy(new Error("WebSocket upgrade timed out")),
      );
      req.end();
    });
    expect(upgradeHeaders?.host).toBe(upstreamHost);
    expect(upgradePath).toBe("/api/v1/grafana/api/live/ws");
    expect(upgradeHeaders?.origin).toBe(target);
    expect(upgradeHeaders?.["x-forwarded-proto"]).toBe("http");
  } finally {
    await vite?.close();
    upstream.closeAllConnections();
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
    if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
    vi.unstubAllEnvs();
  }
}, 20000);
