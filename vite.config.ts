import type { ClientRequest, IncomingMessage } from "node:http";
import { resolve } from "node:path";
import { TLSSocket } from "node:tls";
import react from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";
import { defineConfig } from "vite";

const NODE_IP = process.env.NODE_IP || "localhost";
const apiTarget = `http://${NODE_IP}`;
const analyze = process.env.ANALYZE === "true";

// Vite >= 4.5.6 rejects dev-server requests whose Host header it does not
// recognise, which guards against DNS-rebinding attacks. That check also blocks
// remote preview setups (tunnels, cloud sandboxes, LAN hostnames), where the
// browser reaches the dev server under a hostname Vite cannot infer. Opt those
// hostnames in explicitly, e.g. VITE_ALLOWED_HOSTS="my-preview.example.dev".
// Leaving the variable unset keeps Vite's default, strict behaviour.
const allowedHosts = process.env.VITE_ALLOWED_HOSTS?.split(",")
  .map((host) => host.trim())
  .filter(Boolean);

export default defineConfig({
  plugins: [
    react(),
    analyze && visualizer({ filename: "stats.html", sourcemap: true }),
  ],
  build: {
    sourcemap: analyze,
    chunkSizeWarningLimit: 1024,
  },
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
    },
  },
  server: {
    allowedHosts,
    proxy: {
      // Adapt Grafana's browser origins without changing other API routes.
      "^/api/v1/grafana(?:[/?]|$)": {
        target: apiTarget,
        changeOrigin: true,
        ws: true,
        headers: { "X-Forwarded-Proto": "http" },
        configure(proxy) {
          const targetOrigin = new URL(apiTarget).origin;
          const adaptOrigin = (
            outgoing: ClientRequest,
            incoming: IncomingMessage,
          ) => {
            const raw = incoming.headers.origin;
            if (!raw) return;

            const forwarded = incoming.headers["x-forwarded-proto"];
            const protocol =
              forwarded === "http" || forwarded === "https"
                ? forwarded
                : incoming.socket instanceof TLSSocket
                  ? "https"
                  : "http";
            // Compare the serialized browser origin before replacing the Host.
            let origin = "null";
            try {
              const publicOrigin = new URL(
                `${protocol}://${incoming.headers.host ?? ""}`,
              ).origin;
              if (raw === publicOrigin) origin = targetOrigin;
            } catch {
              // An invalid Host must not turn an untrusted Origin into a trusted one.
            }
            outgoing.setHeader("Origin", origin);
          };
          proxy.on("proxyReq", adaptOrigin);
          proxy.on("proxyReqWs", adaptOrigin);
        },
      },
      "/api/v1": {
        target: apiTarget,
        // Send the target's own Host header instead of the dev server's, so
        // NODE_IP can point at a backend that routes by virtual host.
        changeOrigin: true,
      },
    },
  },
});
