import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

process.env.TZ = "UTC";

// Rendering needs a DOM; pure logic does not, and skipping jsdom setup per
// file is most of what a lib test costs. A .ts test that touches the DOM or
// browser storage opts in with a `// @vitest-environment jsdom` docblock.
const DOM_TESTS = [
  "src/**/*.test.tsx",
  "src/**/hooks/**/*.test.ts",
  "src/foundation/*/use-*.test.ts",
  "src/foundation/providers/**/*.test.ts",
];

export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
    },
  },
  test: {
    globals: true,
    // A fresh VM context per file isolates as a forked process does, but keeps
    // the worker and its loaded dependencies. Contexts pile up in the worker's
    // heap, so a worker past the limit is replaced.
    pool: "vmThreads",
    vmMemoryLimit: "1GB",
    // A local run leaves room for other work; CI keeps Vitest's default.
    maxWorkers: process.env.CI ? undefined : 3,
    setupFiles: ["./src/foundation/testing/setup.ts"],
    server: {
      deps: {
        inline: [
          "@refinedev/react-table",
          // Left to Node, this loads the ESM build of react-router while the
          // app gets the CommonJS one, and the two do not share a context.
          "@refinedev/react-router",
        ],
      },
    },
    projects: [
      {
        extends: true,
        test: { name: "dom", environment: "jsdom", include: DOM_TESTS },
      },
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: ["src/**/*.test.ts"],
          exclude: DOM_TESTS,
        },
      },
    ],
    coverage: {
      // v8 coverage gets slower with every context a vmThreads worker has run,
      // which costs more than the pool saves.
      provider: "istanbul",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/components/ui/**"],
    },
  },
});
