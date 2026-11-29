import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import type { ModelRegistry } from "@/domains/model-registry/types";
import type { RegistryModelVersion } from "@/foundation/types/model-types";
import {
  aliasConflictMessage,
  modelDrawerView,
  modelReferenceItems,
  registryModelRows,
} from "./model-registry-display-models";

const t = ((key: string, values?: object) =>
  values ? `${key}:${JSON.stringify(values)}` : key) as TFunction;
const version = (overrides: Partial<RegistryModelVersion> = {}) =>
  ({ name: "v1", creation_time: "", ...overrides }) as RegistryModelVersion;
const registry = (visibility?: ModelRegistry["visibility"]) =>
  ({ metadata: { name: "team-models" }, visibility }) as ModelRegistry;

it("lists one row per model version, keyed model:version, with blanks as null", () => {
  const rows = registryModelRows([
    {
      name: "org/m",
      versions: [
        version({ alias: "prod", size: "1 GB", creation_time: "2026-01-01" }),
        version({ name: "v2", alias: "" }),
      ],
    },
  ]);
  expect(rows).toEqual([
    {
      key: "org/m:v1",
      model: "org/m",
      version: "v1",
      alias: "prod",
      size: "1 GB",
      createdAt: "2026-01-01",
    },
    {
      key: "org/m:v2",
      model: "org/m",
      version: "v2",
      alias: null,
      size: null,
      createdAt: null,
    },
  ]);
});

describe("modelDrawerView", () => {
  it.each([
    ["public", false],
    ["private", true],
    [undefined, true],
  ] as const)("a %s registry shows the alias: %s", (visibility, shows) => {
    expect(modelDrawerView(registry(visibility), version()).showsAlias).toBe(
      shows,
    );
  });

  it("names the registry before the version has loaded", () => {
    expect(modelDrawerView(registry(), undefined)).toEqual({
      registryName: "team-models",
      showsAlias: true,
      visibility: null,
      version: null,
    });
  });
});

it.each([
  ["Running", true],
  ["Pending", false],
  ["SomethingNew", false],
])("a reference in phase %s is serving: %s", (phase, serving) => {
  const [item] = modelReferenceItems([
    { kind: "Endpoint", name: "e", workspace: "default", phase },
  ]);
  expect(item).toMatchObject({ key: "Endpoint/default/e/", phase, serving });
});

it("keys a catalog reference by its variant and leaves a missing phase null", () => {
  const [item] = modelReferenceItems([
    { kind: "ModelCatalog", name: "c", workspace: "default", variant: "int4" },
  ]);
  expect(item).toMatchObject({
    key: "ModelCatalog/default/c/int4",
    variant: "int4",
    phase: null,
  });
});

it.each([
  [
    { kind: "Model", name: "m", version: "v1" },
    'model_registries.models.edit.conflictModel:{"name":"m","version":"v1"}',
  ],
  [
    { kind: "ModelName", name: "m" },
    'model_registries.models.edit.conflictModelName:{"name":"m"}',
  ],
])("names the alias conflict %j", (conflict, message) => {
  expect(aliasConflictMessage(conflict, t)).toBe(message);
});
