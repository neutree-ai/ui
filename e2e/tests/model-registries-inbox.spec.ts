import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures/base";
import { ApiHelper } from "../helpers/api-helper";

// Import from an NFS registry's inbox (NEU-965). A real NFS export cannot be
// assumed in every e2e environment, so the registry is created with an
// unreachable nfs:// URL, its phase is reported as Connected, and the inbox
// routes are answered by the test. Set E2E_NFS_INBOX_REGISTRY to the name of a
// connected NFS registry in workspace "default" to also list a real inbox.

const nfsRegistry = `test-mr-inbox-${Date.now()}`;
const hfRegistry = `test-mr-inbox-hf-${Date.now()}`;
const REAL_REGISTRY = process.env.E2E_NFS_INBOX_REGISTRY ?? "";

const INBOX = [
  {
    name: "broken",
    size_bytes: 0,
    file_count: 0,
    format: "unknown",
    ready: false,
    claimable: true,
    problems: [
      { severity: "error", code: "empty", message: "directory holds no files" },
    ],
  },
  {
    name: "copying",
    size_bytes: 1024,
    file_count: 2,
    format: "gguf",
    ready: true,
    claimable: true,
    problems: [
      {
        severity: "warning",
        code: "temp_files",
        message: "x.part",
        path: "x.part",
      },
    ],
  },
  {
    name: "slow",
    size_bytes: 0,
    file_count: 0,
    format: "unknown",
    ready: false,
    claimable: true,
    problems: [
      { severity: "error", code: "check_timeout", message: "timed out" },
    ],
  },
  {
    name: "foreign",
    size_bytes: 1024,
    file_count: 1,
    format: "gguf",
    ready: true,
    claimable: false,
    problems: [],
  },
  {
    name: "qwen3",
    size_bytes: 1024,
    file_count: 1,
    format: "safetensors",
    ready: true,
    claimable: true,
    problems: [],
  },
];

/** Reports the test registry as connected, whatever the controller found. */
async function reportConnected(page: Page) {
  await page.route(/\/api\/v1\/model_registries\?/, async (route) => {
    const res = await route.fetch();
    const rows = await res.json();
    for (const row of Array.isArray(rows) ? rows : []) {
      if (row.metadata?.name === nfsRegistry) {
        row.status = {
          ...row.status,
          phase: "Connected",
          inbox: { ready: true },
        };
      }
    }
    await route.fulfill({ response: res, json: rows });
  });
  await page.route(`**/model_registries/${nfsRegistry}/inbox`, (route) =>
    route.fulfill({ json: INBOX }),
  );
  await page.route(`**/model_registries/${nfsRegistry}/models**`, (route) =>
    route.fulfill({ json: [], headers: { "Content-Range": "*/0" } }),
  );
}

test.describe("model registry inbox import", () => {
  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    const api = new ApiHelper(await context.newPage());
    await api.createModelRegistry(nfsRegistry, {
      type: "bentoml",
      url: "nfs://127.0.0.1:/e2e-inbox",
    });
    await api.createModelRegistry(hfRegistry, {
      type: "hugging-face",
      url: "https://huggingface.co",
    });
    await context.close();
  });

  test.afterAll(async ({ browser }) => {
    const context = await browser.newContext();
    const api = new ApiHelper(await context.newPage());
    for (const name of [nfsRegistry, hfRegistry]) {
      await api.deleteModelRegistry(name, { force: true }).catch(() => {});
    }
    await context.close();
  });

  test("lists inbox directories with what blocks or warns", async ({
    modelRegistries,
  }) => {
    const { page } = modelRegistries;
    await reportConnected(page);
    await modelRegistries.goToShow(nfsRegistry);
    await page.getByTestId("inbox-import-open").click();

    const dialog = page.getByTestId("inbox-import-dialog");
    await expect(
      dialog.getByText("nfs://127.0.0.1:/e2e-inbox/inbox/"),
    ).toBeVisible();
    await expect(page.getByTestId("inbox-import-broken")).toBeDisabled();
    await expect(page.getByTestId("inbox-import-copying")).toBeEnabled();
    await expect(page.getByTestId("inbox-temp-files")).toBeVisible();
    await expect(page.getByTestId("inbox-check-timeout")).toBeVisible();
    await expect(page.getByTestId("inbox-import-slow")).toBeDisabled();
    await expect(page.getByTestId("inbox-unclaimable")).toBeVisible();
    await expect(page.getByTestId("inbox-import-foreign")).toBeDisabled();

    await page.getByTestId("inbox-unclaimable").getByRole("button").click();
    await expect(page.getByTestId("inbox-nfs-guide")).toBeVisible();
  });

  test("offers an overwrite when the version exists and sends force", async ({
    modelRegistries,
  }) => {
    const { page } = modelRegistries;
    await reportConnected(page);
    const bodies: unknown[] = [];
    await page.route(
      `**/model_registries/${nfsRegistry}/inbox/qwen3/import`,
      (route) => {
        const body = route.request().postDataJSON();
        bodies.push(body);
        return body.force
          ? route.fulfill({
              status: 201,
              json: { name: "qwen3", version: "v1", warnings: [] },
            })
          : route.fulfill({
              status: 409,
              json: {
                message: "model version already exists",
                reason: "already_exists",
              },
            });
      },
    );

    await modelRegistries.goToShow(nfsRegistry);
    await page.getByTestId("inbox-import-open").click();
    await page.getByTestId("inbox-import-qwen3").click();
    await expect(page.getByTestId("inbox-import-name")).toHaveValue("qwen3");
    await page.getByTestId("inbox-import-version").fill("v1");
    await page.getByTestId("inbox-import-submit").click();

    await expect(
      page.getByTestId("inbox-import-failure-already_exists"),
    ).toBeVisible();
    await page.getByTestId("inbox-overwrite").click();
    await page.getByTestId("inbox-overwrite-confirm").click();

    await expect(page.getByText("Imported as qwen3:v1")).toBeVisible();
    expect(bodies).toEqual([
      { name: "qwen3", version: "v1" },
      { name: "qwen3", version: "v1", force: true },
    ]);
  });

  test("names an endpoint that blocks an overwrite", async ({
    modelRegistries,
  }) => {
    const { page } = modelRegistries;
    await reportConnected(page);
    await page.route(
      `**/model_registries/${nfsRegistry}/inbox/qwen3/import`,
      (route) =>
        route.fulfill({
          status: 409,
          json: {
            message: "model qwen3:v1 is used by an endpoint",
            reason: "in_use",
            references: [
              {
                kind: "Endpoint",
                name: "chat",
                workspace: "default",
                phase: "Running",
              },
            ],
          },
        }),
    );

    await modelRegistries.goToShow(nfsRegistry);
    await page.getByTestId("inbox-import-open").click();
    await page.getByTestId("inbox-import-qwen3").click();
    await page.getByTestId("inbox-import-submit").click();

    const failure = page.getByTestId("inbox-import-failure-in_use");
    await expect(failure).toBeVisible();
    await expect(failure.getByText("chat")).toBeVisible();
  });

  test("is not offered on a registry without an inbox", async ({
    modelRegistries,
  }) => {
    await modelRegistries.goToShow(hfRegistry);
    await expect(
      modelRegistries.page.getByTestId("inbox-import-open"),
    ).toHaveCount(0);
  });

  test("is not offered without model:push", async ({ createTestUser }) => {
    const reader = await createTestUser(["model_registry:read", "model:read"]);
    await reportConnected(reader.page);
    await reader.page.goto(`/#/default/model-registries/show/${nfsRegistry}`);
    await reader.page.getByTestId("show-page").waitFor();
    await expect(reader.page.getByText(nfsRegistry).first()).toBeVisible();
    await expect(reader.page.getByTestId("inbox-import-open")).toHaveCount(0);
  });

  test("lists a real inbox", async ({ modelRegistries }) => {
    test.skip(!REAL_REGISTRY, "E2E_NFS_INBOX_REGISTRY is not set");
    const { page } = modelRegistries;
    await modelRegistries.goToShow(REAL_REGISTRY);
    await page.getByTestId("inbox-import-open").click();
    await expect(page.getByTestId("inbox-refresh")).toBeEnabled({
      timeout: 45_000,
    });
    await expect(page.getByTestId("inbox-list-error")).toHaveCount(0);
  });
});
