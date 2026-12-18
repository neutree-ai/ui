import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@refinedev/core", () => ({
  useSelect: vi.fn(),
  useCustom: ({ url }: { url: string }) => ({
    data: {
      data:
        url === "/rpc/zcache_versions"
          ? []
          : { capabilities: { cluster_cache_providers: [] } },
    },
  }),
}));

// The model dropdown and the exact-name existence lookup both list registry
// models; picking a model reads that version's detail.
vi.mock("@/foundation/model-reference/use-registry-models", () => ({
  useRegistryModels: vi.fn(),
}));
vi.mock("@/foundation/model-reference/use-registry-model-version", () => ({
  useRegistryModelVersion: vi.fn(),
}));

vi.mock("@/foundation/role/WorkspaceField", () => ({
  default: React.forwardRef(() => <div data-testid="workspace-field-mock" />),
}));

vi.mock("@/foundation/hooks/use-workspace", () => ({
  useWorkspace: vi.fn(),
  isValidWorkspace: (v: string | undefined | null) => !!v && v !== "_all_",
}));

vi.mock("@/foundation/scene/VariablesInput", () => ({
  VariablesInput: React.forwardRef(
    (_props: unknown, ref: React.Ref<HTMLDivElement>) => (
      <div data-testid="variables-input-mock" ref={ref} />
    ),
  ),
}));

import { useSelect } from "@refinedev/core";
import { defaultEndpointSpec } from "@/domains/endpoint/lib/endpoint-form-helpers";
import { runtimeEngineAcceleratorConflictPath } from "@/domains/endpoint/lib/endpoint-wizard";
import { makeEndpoint } from "@/domains/endpoint/testing/builders";
import type {
  Endpoint,
  EndpointClusterRef,
  EndpointEngineRef,
} from "@/domains/endpoint/types";
import { useWorkspace } from "@/foundation/hooks/use-workspace";
import { useRegistryModelVersion } from "@/foundation/model-reference/use-registry-model-version";
import { useRegistryModels } from "@/foundation/model-reference/use-registry-models";
import { selectOption } from "@/foundation/testing/interactions";
import { refineForm } from "@/foundation/testing/refine-form";
import { renderForm } from "@/foundation/testing/render-form";
import {
  FULL_T4,
  makeGpuDevice,
  makeNodeResources,
  makeResourceInfo,
  vgpuProduct,
} from "@/foundation/testing/resource-builders";
import type {
  ClusterResourceInfo,
  DeviceResource,
  NodeResourceStatus,
} from "@/foundation/types/resource-types";
import { useEndpointForm } from "./use-endpoint-form";

// --- Fixture builders ---

const T4 = "Tesla-T4";
const L20 = "NVIDIA-L20";

const metadata = (name: string) => ({
  name,
  workspace: "default",
  deletion_timestamp: null,
  creation_timestamp: "",
  update_timestamp: "",
  labels: {},
  annotations: {},
});

function makeCluster(
  name: string,
  {
    type = "kubernetes",
    vgpuEnabled = false,
    supportedResources,
    readyNodes,
    cacheNodes,
    resources,
  }: {
    type?: string;
    vgpuEnabled?: boolean;
    supportedResources?: string[];
    readyNodes?: number;
    cacheNodes?: string[];
    resources?: Partial<ClusterResourceInfo> & {
      nodes?: Record<string, NodeResourceStatus> | null;
    };
  } = {},
): EndpointClusterRef {
  const { nodes = null, ...info } = resources ?? {};
  return {
    metadata: metadata(name),
    spec: {
      type,
      ...(vgpuEnabled && { accelerator_virtualization: { enabled: true } }),
      ...(cacheNodes && {
        cache: {
          provider: "zcache",
          options: { enabled: true, target_nodes: cacheNodes },
        },
      }),
    },
    status: {
      ready_nodes: readyNodes,
      resource_info: resources
        ? {
            allocatable: null,
            available: null,
            ...info,
            node_resources: nodes,
          }
        : null,
      ...(supportedResources && {
        accelerator_virtualization: { supported_resources: supportedResources },
      }),
    },
  };
}

const noResourceCluster = makeCluster("no-resources");

/**
 * Two T4 nodes. node-a has a free card, node-b's card is fully allocated
 * unless `allFree`. `cpu` and `memory` are free amounts for [cluster, node-a,
 * node-b].
 */
function plainGpuCluster({
  name = "plain-gpu",
  type = "kubernetes",
  allFree = false,
  cpu = [20, 10, 10],
  memory = [96, 48, 48],
  cacheNodes,
  extraProducts = {},
}: {
  name?: string;
  type?: string;
  allFree?: boolean;
  cpu?: number[];
  memory?: number[];
  cacheNodes?: string[];
  extraProducts?: Record<string, number>;
} = {}) {
  const node = (index: number, card: DeviceResource) => ({
    allocatable: makeResourceInfo(16, 64, { [T4]: 2 }),
    available: makeResourceInfo(cpu[index], memory[index], { [T4]: 1 }),
    devices: [card],
  });
  return makeCluster(name, {
    type,
    cacheNodes,
    resources: {
      allocatable: makeResourceInfo(32, 128, { [T4]: 4, ...extraProducts }),
      available: makeResourceInfo(cpu[0], memory[0], {
        [T4]: 2,
        ...extraProducts,
      }),
      nodes: {
        "node-a": node(1, makeGpuDevice("GPU-free")),
        "node-b": node(
          2,
          makeGpuDevice(
            "GPU-used",
            allFree ? FULL_T4 : { memory_mib: 0, core_units: 0 },
          ),
        ),
      },
    },
  });
}

/** A cluster that advertises only one accelerator type. */
function onlyAcceleratorCluster(name: string, type: string, product: string) {
  const cluster = plainGpuCluster({ name });
  cluster.status!.resource_info!.node_resources = null;
  const group = { quantity: 1, product_groups: { [product]: 1 } };
  cluster.status!.resource_info!.allocatable!.accelerator_groups = {
    [type]: group,
  };
  cluster.status!.resource_info!.available!.accelerator_groups = {
    [type]: group,
  };
  return cluster;
}

/** Two vGPU-enabled T4 nodes, each with one half-used card. */
function vgpuCluster({
  name = "vgpu",
  supportedResources,
  free = [
    { memory_mib: 7680, core_units: 50 },
    { memory_mib: 7680, core_units: 100 },
  ],
}: {
  name?: string;
  supportedResources?: string[];
  free?: { memory_mib: number; core_units: number }[];
} = {}) {
  return makeCluster(name, {
    vgpuEnabled: true,
    supportedResources,
    resources: {
      allocatable: makeResourceInfo(16, 64, {
        [T4]: vgpuProduct(2, 30720, 200),
      }),
      available: makeResourceInfo(12, 48, { [T4]: vgpuProduct(1, 15360, 150) }),
      nodes: {
        "node-a": {
          allocatable: makeResourceInfo(16, 64, {
            [T4]: vgpuProduct(2, 30720, 200),
          }),
          available: makeResourceInfo(12, 48, {
            [T4]: vgpuProduct(1, 15360, 150),
          }),
          devices: [makeGpuDevice("GPU-a", free[0])],
        },
        "node-b": {
          allocatable: makeResourceInfo(16, 64, { [T4]: { quantity: 1 } }),
          available: makeResourceInfo(12, 48, { [T4]: { quantity: 0 } }),
          devices: [makeGpuDevice("GPU-b", free[1])],
        },
      },
    },
  });
}

/** vGPU aggregates with no node topology. */
const vgpuAggregateCluster = makeCluster("vgpu-aggregate", {
  vgpuEnabled: true,
  readyNodes: 2,
  resources: {
    allocatable: makeResourceInfo(16, 64, { [T4]: vgpuProduct(2, 30720, 200) }),
    available: makeResourceInfo(12, 48, { [T4]: vgpuProduct(1, 15360, 150) }),
  },
});

/**
 * One fully usable card plus two whose 2 GiB residual cannot hold a 4 GiB
 * vGPU card: card capacity is 1 while summed memory and core stay ample.
 */
const oneUsableCardCluster = makeCluster("one-usable-card", {
  vgpuEnabled: true,
  resources: {
    allocatable: makeResourceInfo(16, 64, { [T4]: { quantity: 3 } }),
    available: makeResourceInfo(12, 48, { [T4]: { quantity: 1 } }),
    nodes: {
      "node-a": makeNodeResources({
        allocatable: makeResourceInfo(16, 64),
        available: makeResourceInfo(12, 48),
        devices: [
          makeGpuDevice("GPU-a", { memory_mib: 7680, core_units: 100 }),
          ...["GPU-b", "GPU-c"].map((uuid) =>
            makeGpuDevice(
              uuid,
              { memory_mib: 2048, core_units: 100 },
              { allocatable: { memory_mib: 8192, core_units: 100 } },
            ),
          ),
        ],
      }),
    },
  },
});

/** Two 45 GiB L20 cards with 1012 MiB and 7156 MiB left. */
const fragmentedL20Cluster = (() => {
  const allocatable = makeResourceInfo(64, 256, {
    [L20]: vgpuProduct(2, 92136, 200),
  });
  const available = makeResourceInfo(48, 192, {
    [L20]: vgpuProduct(2, 8168, 45),
  });
  const card = (uuid: string, memory_mib: number, core_units: number) =>
    makeGpuDevice(
      uuid,
      { memory_mib, core_units },
      { product: L20, allocatable: { memory_mib: 46068, core_units: 100 } },
    );
  return makeCluster("fragmented-l20", {
    vgpuEnabled: true,
    resources: {
      allocatable,
      available,
      accelerator_metadata: {
        nvidia_gpu: { products: { [L20]: { memory_total_mib: 46068 } } },
      },
      nodes: {
        "node-l20": {
          allocatable,
          available,
          devices: [card("GPU-l20-a", 1012, 30), card("GPU-l20-b", 7156, 15)],
        },
      },
    },
  });
})();

/** Two T4 cards with 60 of 100 core units free each. */
const fractionalSlotsCluster = makeCluster("fractional-slots", {
  resources: {
    allocatable: makeResourceInfo(16, 64, { [T4]: { quantity: 2 } }),
    available: makeResourceInfo(12, 48, { [T4]: { quantity: 2 } }),
    nodes: {
      "node-a": makeNodeResources({
        allocatable: makeResourceInfo(16, 64),
        available: makeResourceInfo(12, 48),
        devices: ["GPU-a", "GPU-b"].map((uuid) =>
          makeGpuDevice(uuid, { memory_mib: 9216, core_units: 60 }),
        ),
      }),
    },
  },
});

/** Form-shaped resources for one replica. */
const formResources = ({
  cpu = 2,
  memory = 8,
  gpu = 1,
  product = T4,
  virtualization,
}: {
  cpu?: number;
  memory?: number;
  gpu?: number;
  product?: string;
  virtualization?: Record<string, number>;
} = {}) => ({
  cpu,
  memory,
  gpu,
  accelerator: {
    type: "nvidia_gpu",
    product,
    ...(virtualization && { virtualization }),
  },
});

/** Backend-shaped resources: string quantities and flat vGPU keys. */
const backendResources = ({
  cpu = 2,
  memory = 8,
  gpu = 1,
  product = T4,
  virtualization,
}: {
  cpu?: number;
  memory?: number | string;
  gpu?: number;
  product?: string;
  virtualization?: { memory_mib: number; core_percent: number };
} = {}) => ({
  cpu: String(cpu),
  memory: String(memory),
  gpu: String(gpu),
  accelerator: {
    type: "nvidia_gpu",
    product,
    ...(virtualization && {
      "virtualization.memory_mib": String(virtualization.memory_mib),
      "virtualization.core_percent": String(virtualization.core_percent),
    }),
  },
});

const allocation = (
  node: string,
  uuid?: string,
  memory_mib = 0,
  core_units = 0,
) => ({
  instance_id: `${node}-${uuid ?? "cpu"}`,
  node_id: node,
  devices: uuid
    ? [{ uuid, product: T4, memory_mib, core_units, node_id: node }]
    : [],
});

const catalogA = {
  id: 1,
  metadata: { name: "vllm-llama" },
  spec: {
    model: {
      name: "llama-3",
      version: "1.0",
      registry: "hf",
      file: "model.bin",
      task: "text-generation",
    },
    engine: { engine: "vllm", version: "0.6.0" },
    resources: { cpu: "4", memory: "8", gpu: "1", accelerator: null },
    replicas: { num: 2 },
    deployment_options: { scheduler: { type: "roundrobin" } },
    variables: { engine_args: { tensor_parallel: "1" } },
    env: {},
  },
};

const catalogB = {
  id: 2,
  metadata: { name: "llama-cpp-basic" },
  spec: {
    model: {
      name: "tiny-model",
      version: "2.0",
      registry: "local",
      file: "",
      task: "embedding",
    },
    engine: { engine: "llama-cpp", version: "1.0.0" },
    resources: null,
    replicas: null,
    deployment_options: null,
    variables: null,
    env: null,
  },
};

/** A recipe-shaped catalog: it has variants, composed into the form. */
function recipeCatalog({
  id = 3,
  name = "recipe-mc",
  annotations,
  model = {},
  variant = {},
  features,
}: {
  id?: number;
  name?: string;
  annotations?: Record<string, string>;
  model?: Record<string, unknown>;
  variant?: Record<string, unknown>;
  features?: unknown[];
} = {}) {
  return {
    id,
    metadata: { name, ...(annotations && { annotations }) },
    spec: {
      engine: { engine: "vllm", version: "0.8.5" },
      variants: {
        default: {
          ...variant,
          model: {
            name: "org/recipe-model",
            version: "",
            registry: "hf",
            file: "",
            task: "text-generation",
            ...model,
          },
        },
      },
      ...(features && { features }),
    },
  };
}

const engineRef = (
  name: string,
  versions: EndpointEngineRef["spec"]["versions"] = [
    { version: "v1", values_schema: {} },
  ],
): EndpointEngineRef => ({
  metadata: metadata(name),
  spec: {
    versions,
    supported_tasks: ["text-generation"],
  },
});

const registryModelsResult = (models: unknown[] = [], page: unknown = null) =>
  ({
    page,
    models,
    total: page ? models.length : null,
    isLoading: false,
    isFetching: false,
    error: null,
    refetch: vi.fn(),
  }) as unknown as ReturnType<typeof useRegistryModels>;

const modelVersionResult = (model: unknown = null, isLoading = false) =>
  ({
    model,
    isLoading,
    isFetching: isLoading,
    error: null,
    refetch: vi.fn(),
  }) as unknown as ReturnType<typeof useRegistryModelVersion>;

// --- Harness ---

type Lists = {
  catalogs?: unknown[];
  clusters?: EndpointClusterRef[];
  registries?: unknown[];
  engines?: unknown[];
  /** False while the lists are only the cached copy from an earlier visit. */
  fetchedAfterMount?: boolean;
};

function mockLists({
  catalogs = [catalogA, catalogB],
  clusters = [],
  registries = [],
  engines = [],
  fetchedAfterMount = true,
}: Lists = {}) {
  const lists: Record<string, unknown[]> = {
    model_catalogs: catalogs,
    clusters,
    model_registries: registries,
    engines,
  };
  vi.mocked(useSelect).mockImplementation(((opts: { resource: string }) => ({
    query: {
      data: { data: lists[opts.resource] ?? [] },
      isLoading: false,
      isFetchedAfterMount: fetchedAfterMount,
    },
  })) as unknown as typeof useSelect);
}

function renderEndpointForm(
  action: "create" | "edit" = "create",
  lists?: Lists,
) {
  if (lists) mockLists(lists);
  return renderForm(
    () => useEndpointForm({ action }),
    (r) => (
      <>
        {r.metadataFields}
        {action === "create" ? r.wizardProfileFields : r.templateFields}
        {r.runtimeFields}
        {r.resourceFields}
        {r.customizeFields}
        {r.wizardEstimateFields}
      </>
    ),
  );
}

type Rendered = ReturnType<typeof renderEndpointForm>["result"];

function formError(result: Rendered, path: string) {
  let current: unknown = result.current.form.formState.errors;
  for (const segment of path.split(".")) {
    if (!current || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current as { message?: string } | undefined;
}

function setValues(result: Rendered, values: Record<string, unknown>) {
  act(() => {
    for (const [name, value] of Object.entries(values)) {
      result.current.form.setValue(name as never, value as never);
    }
  });
}

const fieldValue = (result: Rendered, name: string) =>
  result.current.form.getValues(name as never);

async function submit(result: Rendered) {
  await act(async () => {
    await result.current.form.refineCore.onFinish(
      result.current.form.getValues(),
    );
  });
  return refineForm.onFinish.mock.calls[0]?.[0];
}

async function validate(result: Rendered, name?: string) {
  await act(async () => {
    await result.current.form.trigger(name as never);
  });
}

function openCombobox(fieldName: string) {
  const trigger = screen
    .getByTestId(`field-${fieldName}`)
    .querySelector('button[role="combobox"]');
  if (!trigger) throw new Error(`no combobox in field-${fieldName}`);
  fireEvent.click(trigger);
  return trigger as HTMLButtonElement;
}

/** Creating starts from a directly chosen model; the catalog picker appears
 * once the catalog source is chosen. */
function selectCatalog(label: string) {
  if (!screen.queryByTestId("field--model-catalog")) {
    fireEvent.click(
      screen.getByRole("button", { name: "endpoints.modelSource.catalog" }),
    );
  }
  selectOption("-model-catalog", label);
}

const memoryInput = () =>
  screen.getByRole("spinbutton", {
    name: /endpoints.fields.singleCardMemory/i,
  }) as HTMLInputElement;

const coreInput = () =>
  screen.getByRole("spinbutton", {
    name: /endpoints.fields.vgpuCoreLimit/i,
  }) as HTMLInputElement;

function typeInto(input: HTMLInputElement, value: string) {
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
}

function selectGpuAllocationMode(mode: "full" | "vgpu") {
  const modeField = screen.getByTestId("endpoint-gpu-allocation-mode");
  fireEvent.click(
    within(modeField).getByRole("button", {
      name:
        mode === "full" ? "endpoints.fields.fullGpu" : "endpoints.fields.vgpu",
    }),
  );
}

const currentRequest = () =>
  screen.getByTestId("endpoint-current-request-grid").textContent;

const VIRTUALIZATION = "spec.resources.accelerator.virtualization";

beforeEach(() => {
  mockLists();
  vi.mocked(useWorkspace).mockReturnValue({ current: "default" } as never);
  vi.mocked(useRegistryModels).mockReturnValue(registryModelsResult());
  vi.mocked(useRegistryModelVersion).mockReturnValue(modelVersionResult());
});

// --- Tests ---

describe("engine defaults", () => {
  const ascendAccelerator = {
    type: "ascend_gpu",
    product: "Huawei-Ascend-910",
  };

  it("leaves create engine and version empty regardless of the accelerator", async () => {
    const view = renderEndpointForm("create", {
      engines: [
        engineRef("llama-cpp", [{ version: "v0.3.0" }]),
        engineRef("vllm", [
          { version: "v0.11.0", images: { nvidia_gpu: {} } },
          {
            version: "v0.10.0",
            images: { nvidia_gpu: {}, ascend_gpu: {} },
          },
        ]),
      ],
    });

    setValues(view.result, {
      "spec.resources.accelerator": ascendAccelerator,
    });

    await waitFor(() =>
      expect(fieldValue(view.result, "spec.engine")).toEqual({
        engine: "",
        version: "",
      }),
    );
  });

  it("picks the newest version and reports an incompatible accelerator", async () => {
    const view = renderEndpointForm("create", {
      engines: [
        engineRef("vllm", [
          { version: "v0.11.0", images: { nvidia_gpu: {} } },
          {
            version: "v0.10.0",
            images: { nvidia_gpu: {}, ascend_gpu: {} },
          },
        ]),
      ],
    });
    setValues(view.result, {
      "spec.resources.accelerator": ascendAccelerator,
    });

    selectOption("spec.engine.engine", "vllm");
    await waitFor(() =>
      expect(fieldValue(view.result, "spec.engine")).toEqual({
        engine: "vllm",
        version: "v0.11.0",
      }),
    );

    await validate(view.result, runtimeEngineAcceleratorConflictPath);
    expect(
      formError(view.result, runtimeEngineAcceleratorConflictPath)?.message,
    ).toMatch(/^endpoints\.messages\.engineAcceleratorConflict:/);
    expect(fieldValue(view.result, "spec.resources.accelerator")).toEqual(
      ascendAccelerator,
    );

    selectOption("spec.engine.version", "v0.10.0");
    await waitFor(() =>
      expect(
        formError(view.result, runtimeEngineAcceleratorConflictPath),
      ).toBeUndefined(),
    );
    expect(fieldValue(view.result, "spec.resources.accelerator")).toEqual(
      ascendAccelerator,
    );
  });

  it("keeps both selections while the conflict is being corrected", async () => {
    const view = renderEndpointForm("create", {
      engines: [
        engineRef("vllm", [
          { version: "v0.11.0", images: { nvidia_gpu: {} } },
          {
            version: "v0.10.0",
            images: { nvidia_gpu: {}, ascend_gpu: {} },
          },
        ]),
      ],
    });
    setValues(view.result, {
      "spec.engine": { engine: "vllm", version: "v0.11.0" },
      "spec.resources.accelerator": ascendAccelerator,
    });

    expect(fieldValue(view.result, "spec.resources.accelerator")).toEqual(
      ascendAccelerator,
    );

    await validate(view.result, runtimeEngineAcceleratorConflictPath);
    expect(
      formError(view.result, runtimeEngineAcceleratorConflictPath)?.message,
    ).toMatch(/^endpoints\.messages\.engineAcceleratorConflict:/);
    expect(formError(view.result, "spec.engine")).toBeUndefined();
    expect(formError(view.result, "spec.engine.version")).toBeUndefined();
    screen.getByTestId("endpoint-resources-engine-accelerator-conflict");
    screen.getByTestId("endpoint-engine-accelerator-conflict");
    expect(
      formError(view.result, "spec.resources.accelerator"),
    ).toBeUndefined();

    selectOption("spec.engine.version", "v0.10.0");
    await waitFor(() =>
      expect(
        formError(view.result, runtimeEngineAcceleratorConflictPath),
      ).toBeUndefined(),
    );
    expect(fieldValue(view.result, "spec.resources.accelerator")).toEqual(
      ascendAccelerator,
    );
    expect(fieldValue(view.result, "spec.engine")).toEqual({
      engine: "vllm",
      version: "v0.10.0",
    });
  });

  it("allows selecting an incompatible accelerator and reports the conflict", async () => {
    const cluster = plainGpuCluster();
    const ascend = {
      quantity: 1,
      product_groups: { "Ascend-910B": 1 },
    };
    cluster.status!.resource_info!.allocatable!.accelerator_groups!.ascend_npu =
      ascend;
    cluster.status!.resource_info!.available!.accelerator_groups!.ascend_npu =
      ascend;

    const view = renderEndpointForm("create", {
      clusters: [cluster],
      engines: [
        engineRef("vllm", [{ version: "v0.11.0", images: { nvidia_gpu: {} } }]),
      ],
    });
    setValues(view.result, {
      "spec.engine": { engine: "vllm", version: "v0.11.0" },
      "spec.cluster": "plain-gpu",
    });

    openCombobox("spec.resources.accelerator");
    const option = screen.getByRole("option", { name: /Ascend-910B/ });
    expect(option.getAttribute("aria-disabled")).not.toBe("true");
    fireEvent.click(option);

    await waitFor(() =>
      expect(fieldValue(view.result, "spec.resources.accelerator")).toEqual({
        type: "ascend_npu",
        product: "Ascend-910B",
      }),
    );
    await validate(view.result, runtimeEngineAcceleratorConflictPath);
    expect(
      formError(view.result, runtimeEngineAcceleratorConflictPath)?.message,
    ).toMatch(/^endpoints\.messages\.engineAcceleratorConflict:/);
    screen.getByTestId("endpoint-resources-engine-accelerator-conflict");
  });

  it("warns but allows an engine version with unknown image support", async () => {
    const view = renderEndpointForm("create", {
      engines: [engineRef("vllm", [{ version: "v0.20.0", images: {} }])],
    });

    setValues(view.result, {
      "spec.resources.accelerator": ascendAccelerator,
    });

    selectOption("spec.engine.engine", "vllm");
    await screen.findByTestId("endpoint-engine-accelerator-unknown");
    screen.getByTestId("endpoint-resources-engine-accelerator-unknown");
    expect(fieldValue(view.result, "spec.resources.accelerator")).toEqual(
      ascendAccelerator,
    );

    await validate(view.result, runtimeEngineAcceleratorConflictPath);
    expect(
      formError(view.result, runtimeEngineAcceleratorConflictPath),
    ).toBeUndefined();
  });

  it("summarizes when the selected engine supports no accelerator in the cluster", async () => {
    const view = renderEndpointForm("create", {
      clusters: [onlyAcceleratorCluster("ascend", "ascend_npu", "Ascend-910B")],
      engines: [
        engineRef("vllm", [{ version: "v0.11.0", images: { nvidia_gpu: {} } }]),
      ],
    });
    setValues(view.result, {
      "spec.engine": { engine: "vllm", version: "v0.11.0" },
      "spec.cluster": "ascend",
    });

    await screen.findByTestId("endpoint-resources-no-compatible-accelerator");
    openCombobox("spec.resources.accelerator");
    expect(
      screen
        .getByRole("option", { name: /Ascend-910B/ })
        .getAttribute("aria-disabled"),
    ).not.toBe("true");
  });

  it("keeps an explicit engine through accelerator and cluster changes", async () => {
    const view = renderEndpointForm("create", {
      clusters: [
        onlyAcceleratorCluster("ascend-a", "ascend_gpu", "Huawei-Ascend-910"),
        onlyAcceleratorCluster("ascend-b", "ascend_gpu", "Huawei-Ascend-910"),
        onlyAcceleratorCluster("nvidia", "nvidia_gpu", T4),
      ],
      engines: [
        engineRef("llama-cpp", [{ version: "v0.3.0" }]),
        engineRef("vllm", [
          {
            version: "v0.10.0",
            images: { nvidia_gpu: {}, ascend_gpu: {} },
          },
        ]),
      ],
    });
    setValues(view.result, {
      "spec.cluster": "ascend-a",
      "spec.resources.accelerator": ascendAccelerator,
      "spec.engine": { engine: "vllm", version: "v0.10.0" },
    });

    setValues(view.result, { "spec.cluster": "ascend-b" });
    await waitFor(() =>
      expect(fieldValue(view.result, "spec.resources.accelerator")).toEqual(
        ascendAccelerator,
      ),
    );
    expect(fieldValue(view.result, "spec.engine")).toEqual({
      engine: "vllm",
      version: "v0.10.0",
    });

    setValues(view.result, { "spec.cluster": "nvidia" });
    await waitFor(() => {
      expect(fieldValue(view.result, "spec.resources.accelerator")).toBeNull();
      expect(fieldValue(view.result, "spec.resources.gpu")).toBe("0");
      expect(fieldValue(view.result, "spec.engine")).toEqual({
        engine: "vllm",
        version: "v0.10.0",
      });
    });
  });
});

describe("create vs edit", () => {
  it.each([
    { action: "create" as const, locked: false },
    { action: "edit" as const, locked: true },
  ])(
    "$action: model source choice hidden and name and cluster locked: $locked",
    async ({ action, locked }) => {
      renderEndpointForm(action, { clusters: [vgpuCluster()] });

      expect(
        screen.queryByRole("button", {
          name: "endpoints.modelSource.catalog",
        }) === null,
      ).toBe(locked);
      expect(
        screen.getByTestId("field-metadata.name").querySelector("input")
          ?.disabled,
      ).toBe(locked);
      const cluster = await within(
        screen.getByTestId("field-spec.cluster"),
      ).findByRole("combobox");
      expect(cluster.hasAttribute("disabled")).toBe(locked);
    },
  );

  it("keeps an edited endpoint's cluster selectable when it is not listed", async () => {
    const { result } = renderEndpointForm("edit", {
      clusters: [vgpuCluster()],
    });

    setValues(result, { "spec.cluster": "unlisted-cluster" });

    const cluster = await within(
      screen.getByTestId("field-spec.cluster"),
    ).findByRole("combobox");
    expect(cluster.textContent).toContain("unlisted-cluster");
  });

  it("shows node count in cluster capacity rather than beside the selector", async () => {
    const { result } = renderEndpointForm("create", {
      clusters: [plainGpuCluster()],
    });

    setValues(result, { "spec.cluster": "plain-gpu" });

    expect(
      screen.queryByTestId("endpoint-scheduling-target-node-count"),
    ).toBeNull();
    fireEvent.click(screen.getByTestId("endpoint-cluster-details-toggle"));
    await waitFor(() =>
      expect(
        screen.getByTestId("endpoint-cluster-node-count").textContent,
      ).toContain("2"),
    );
  });
});

describe("loading an existing endpoint", () => {
  const storedVgpu = { memory_mib: 8192, core_percent: 50 };

  it("normalizes the backend record for the form", () => {
    renderEndpointForm("edit");

    const { select } = (
      refineForm.options as {
        refineCoreProps: {
          queryOptions: {
            select: (response: { data: unknown }) => {
              data: { spec: { resources: unknown } };
            };
          };
        };
      }
    ).refineCoreProps.queryOptions;
    const selected = select({
      data: {
        metadata: metadata("endpoint"),
        spec: {
          resources: backendResources({
            memory: "8Gi",
            virtualization: storedVgpu,
          }),
        },
      },
    });

    expect(selected.data.spec.resources).toEqual(
      formResources({ virtualization: storedVgpu }),
    );
  });

  it("syncs the loaded resources into the form", async () => {
    refineForm.queryData = {
      spec: {
        resources: backendResources({
          memory: "8Gi",
          virtualization: storedVgpu,
        }),
      },
    };
    const { result } = renderEndpointForm("edit");

    await waitFor(() =>
      expect(fieldValue(result, "spec.resources")).toEqual(
        formResources({ virtualization: storedVgpu }),
      ),
    );
  });

  it("does not overwrite resources the user edited with the loaded ones", async () => {
    refineForm.queryData = {
      spec: { resources: backendResources({ virtualization: storedVgpu }) },
    };
    const { result } = renderEndpointForm("edit", {
      clusters: [vgpuCluster()],
    });
    await waitFor(() =>
      expect(fieldValue(result, `${VIRTUALIZATION}.memory_mib`)).toBe(8192),
    );
    setValues(result, { "spec.cluster": "vgpu" });

    typeInto(memoryInput(), "4");

    expect(fieldValue(result, `${VIRTUALIZATION}.memory_mib`)).toBe(4096);
  });
});

describe("vGPU split inputs", () => {
  it("edits the core limit and the single-card memory (GiB in, MiB stored) independently", () => {
    const { result } = renderEndpointForm("create", {
      clusters: [vgpuCluster()],
    });
    setValues(result, {
      "spec.cluster": "vgpu",
      "spec.resources.accelerator": { type: "nvidia_gpu", product: T4 },
    });
    selectGpuAllocationMode("vgpu");

    typeInto(coreInput(), "25");
    expect(fieldValue(result, VIRTUALIZATION)).toEqual({ core_percent: 25 });

    typeInto(memoryInput(), "4");
    expect(fieldValue(result, VIRTUALIZATION)).toEqual({
      core_percent: 25,
      memory_mib: 4096,
    });
  });

  it.each([
    {
      supported: undefined,
      coreDisabled: false,
      memoryDisabled: false,
      hint: "endpoints.messages.vgpuCoreLimitUnlimitedHint",
      kept: { memory_mib: 8192, core_percent: 50 },
    },
    {
      supported: ["virtualization.memory_mib"],
      coreDisabled: true,
      memoryDisabled: false,
      hint: "endpoints.messages.vgpuCoreLimitUnsupportedMode",
      kept: { memory_mib: 8192 },
    },
    {
      supported: [],
      coreDisabled: true,
      memoryDisabled: true,
      hint: null,
      kept: undefined,
    },
  ])(
    "supported resources $supported: disables core $coreDisabled, memory $memoryDisabled and keeps $kept",
    async ({ supported, coreDisabled, memoryDisabled, hint, kept }) => {
      const { result } = renderEndpointForm("create", {
        clusters: [vgpuCluster({ supportedResources: supported })],
      });
      setValues(result, {
        "spec.cluster": "vgpu",
        "spec.resources": formResources({
          virtualization: { memory_mib: 8192, core_percent: 50 },
        }),
      });
      const modeControl = screen.queryByTestId("endpoint-gpu-allocation-mode");
      if (modeControl) selectGpuAllocationMode("vgpu");

      if (supported?.length === 0) {
        expect(
          screen.queryByTestId("endpoint-virtual-card-split-group"),
        ).toBeNull();
        await waitFor(() =>
          expect(fieldValue(result, VIRTUALIZATION)).toBeUndefined(),
        );
        return;
      }

      expect(coreInput().disabled).toBe(coreDisabled);
      expect(memoryInput().disabled).toBe(memoryDisabled);
      if (hint) screen.getByText(hint);
      await waitFor(() =>
        expect(fieldValue(result, VIRTUALIZATION)).toEqual(kept),
      );
    },
  );

  it("drops the virtualization on a cluster without vGPU", async () => {
    const { result } = renderEndpointForm("create", {
      clusters: [noResourceCluster],
    });

    setValues(result, {
      "spec.cluster": "no-resources",
      "spec.resources.accelerator": formResources({
        virtualization: { memory_mib: 10240, core_percent: 30 },
      }).accelerator,
    });

    await waitFor(() =>
      expect(fieldValue(result, VIRTUALIZATION)).toBeUndefined(),
    );
  });

  it("bounds the memory by what each requested card can still place", async () => {
    const { result } = renderEndpointForm("create", {
      clusters: [fragmentedL20Cluster],
    });
    setValues(result, {
      "spec.cluster": "fragmented-l20",
      "spec.resources": formResources({ gpu: 0, product: L20 }),
    });
    selectGpuAllocationMode("vgpu");
    // The roomier card has 7156 MiB left, shown as 7 GiB.
    expect(memoryInput().max).toBe("7");

    typeInto(memoryInput(), "1");
    expect(fieldValue(result, VIRTUALIZATION)).toEqual({ memory_mib: 1024 });

    // Two cards per replica must both fit: the smaller card leaves 1012 MiB.
    setValues(result, { "spec.resources.gpu": 2 });
    await waitFor(() =>
      expect(fieldValue(result, `${VIRTUALIZATION}.memory_mib`)).toBe(1012),
    );
    expect(memoryInput().value).toBe("1");
    expect(currentRequest()).toContain("2.0 / 2.0");
    expect(
      screen.queryByText("endpoints.messages.vgpuResourcesInsufficient"),
    ).toBeNull();

    setValues(result, { "spec.replicas.num": 2 });
    await waitFor(() => expect(currentRequest()).toContain("4.0 / 2.0"));
    screen.getByText("endpoints.messages.vgpuResourcesInsufficient");
    expect(
      screen
        .getByRole("spinbutton", {
          name: /endpoints.fields.vgpuCount/i,
        })
        .hasAttribute("max"),
    ).toBe(false);
  });
});

describe("capacity checks", () => {
  // Every message that explains why a request cannot be placed.
  const PLACEMENT_MESSAGES = [
    "noMatchingAccelerator",
    "noNodeCanScheduleFullGpuRequest",
    "fullGpuCardCapacityInsufficient",
    "fullGpuResourcesInsufficient",
    "fractionalGpuResourcesInsufficient",
    "partialGpuReplicaPlacement",
    "vgpuResourcesInsufficient",
    "vgpuMemoryResourcesInsufficient",
    "vgpuCoreResourcesInsufficient",
    "noNodeCanScheduleVgpuRequest",
    "cpuResourcesInsufficient",
    "noNodeCanScheduleCpuRequest",
    "memoryResourcesInsufficient",
    "noNodeCanScheduleMemoryRequest",
    "noNodeCanScheduleCombinedResourceRequest",
  ];
  const shownMessages = () =>
    PLACEMENT_MESSAGES.filter(
      (key) =>
        screen.queryAllByText(new RegExp(`^endpoints\\.messages\\.${key}(:|$)`))
          .length > 0,
    );
  const quarterCard = { memory_mib: 4096, core_percent: 50 };

  it("only shows the card count when an accelerator is selected", async () => {
    const { result } = renderEndpointForm("create", {
      clusters: [plainGpuCluster()],
    });
    setValues(result, {
      "spec.cluster": "plain-gpu",
      "spec.resources.accelerator": null,
      "spec.resources.gpu": "0",
    });

    expect(
      screen.queryByRole("spinbutton", {
        name: /endpoints.fields.physicalGpuCount/i,
      }),
    ).toBeNull();

    setValues(result, {
      "spec.resources.accelerator": { type: "nvidia_gpu", product: T4 },
    });
    await screen.findByRole("spinbutton", {
      name: /endpoints.fields.physicalGpuCount/i,
    });

    setValues(result, { "spec.resources.gpu": 2 });
    openCombobox("spec.resources.accelerator");
    fireEvent.click(
      screen.getByRole("option", {
        name: "components.ui.combobox.clearSelection",
      }),
    );

    await waitFor(() =>
      expect(fieldValue(result, "spec.resources.gpu")).toBe("0"),
    );
    expect(
      screen.queryByRole("spinbutton", {
        name: /endpoints.fields.physicalGpuCount/i,
      }),
    ).toBeNull();
  });

  it("keeps full-card capacity consistent with a passing placement at a floating-point boundary", () => {
    const cluster = plainGpuCluster();
    cluster.status!.resource_info!.node_resources!["node-a"].devices![0]
      .available!.core_units = 100 - 5e-7;
    const { result } = renderEndpointForm("create", { clusters: [cluster] });
    setValues(result, {
      "spec.cluster": "plain-gpu",
      "spec.resources": formResources(),
    });
    expect(result.current.submitBlocked).toBe(false);
    expect(currentRequest()).toContain("1.0 / 1.0");
    expect(
      result.current.reviewContext.clusterCapacity?.find(
        (metric) => metric.key === "cards",
      ),
    ).toMatchObject({ requested: 1, available: 1 });
  });

  it("keeps card count per replica uncapped by aggregate availability", async () => {
    const { result } = renderEndpointForm("create", {
      clusters: [plainGpuCluster({ allFree: true })],
    });
    setValues(result, {
      "spec.cluster": "plain-gpu",
      "spec.resources": formResources({ gpu: 1 }),
    });

    const cardInput = screen.getByRole("spinbutton", {
      name: /endpoints.fields.physicalGpuCount/i,
    }) as HTMLInputElement;
    expect(cardInput.hasAttribute("max")).toBe(false);

    setValues(result, { "spec.replicas.num": 3 });
    await waitFor(() => {
      expect(cardInput.hasAttribute("max")).toBe(false);
      expect(currentRequest()).toContain("3.0 / 2.0");
    });
    await waitFor(() =>
      expect(shownMessages()).toContain("fullGpuCardCapacityInsufficient"),
    );
  });

  it.each([
    {
      case: "two cards per replica but one free card per node",
      cluster: plainGpuCluster({ allFree: true }),
      resources: formResources({ gpu: 2 }),
      shown: ["noNodeCanScheduleFullGpuRequest"],
    },
    {
      case: "more full cards than are free",
      cluster: plainGpuCluster(),
      resources: formResources({ gpu: 2 }),
      shown: ["fullGpuCardCapacityInsufficient"],
    },
    {
      case: "more GPU replicas than cards while CPU and memory suffice",
      cluster: plainGpuCluster({
        allFree: true,
        cpu: [16, 8, 8],
        memory: [64, 32, 32],
      }),
      replicas: 3,
      resources: formResources({ cpu: 4, memory: 20 }),
      shown: ["fullGpuCardCapacityInsufficient"],
    },
    {
      case: "more half-card replicas than per-card core allows",
      cluster: fractionalSlotsCluster,
      replicas: 3,
      resources: formResources({ gpu: 0.5 }),
      shown: [
        "fractionalGpuResourcesInsufficient",
        "partialGpuReplicaPlacement",
      ],
    },
    {
      case: "more vGPU replicas than usable cards",
      cluster: oneUsableCardCluster,
      replicas: 2,
      resources: formResources({
        virtualization: { memory_mib: 4096, core_percent: 100 },
      }),
      shown: ["partialGpuReplicaPlacement", "vgpuResourcesInsufficient"],
    },
    {
      case: "more vGPU memory and core than the cluster has",
      cluster: vgpuCluster(),
      replicas: 2,
      resources: formResources({
        gpu: 2,
        virtualization: { memory_mib: 4096, core_percent: 100 },
      }),
      shown: [
        "vgpuResourcesInsufficient",
        "vgpuMemoryResourcesInsufficient",
        "vgpuCoreResourcesInsufficient",
      ],
    },
    {
      case: "two vGPU cards per replica on nodes with one card each",
      cluster: vgpuCluster({
        free: [
          { memory_mib: 7680, core_units: 100 },
          { memory_mib: 7680, core_units: 100 },
        ],
      }),
      resources: formResources({ gpu: 2, virtualization: quarterCard }),
      shown: ["noNodeCanScheduleVgpuRequest"],
    },
    {
      case: "more CPU than any GPU node has",
      cluster: plainGpuCluster({ allFree: true, cpu: [2, 1, 1] }),
      resources: formResources({ cpu: 2 }),
      shown: ["noNodeCanScheduleCpuRequest"],
    },
    {
      case: "more CPU than the cluster has",
      cluster: plainGpuCluster({ allFree: true, cpu: [2, 1, 1] }),
      resources: formResources({ cpu: 3 }),
      shown: ["cpuResourcesInsufficient"],
    },
    {
      case: "more memory than any GPU node has",
      cluster: plainGpuCluster({ allFree: true, memory: [16, 8, 8] }),
      resources: formResources({ memory: 16 }),
      shown: ["noNodeCanScheduleMemoryRequest"],
    },
    {
      case: "CPU and memory that only fit on different nodes",
      cluster: plainGpuCluster({
        allFree: true,
        cpu: [5, 4, 1],
        memory: [5, 1, 4],
      }),
      resources: formResources({ cpu: 4, memory: 4 }),
      shown: ["noNodeCanScheduleCombinedResourceRequest"],
    },
  ])(
    "blocks $case and says why",
    async ({ cluster, replicas = 1, resources, shown }) => {
      const { result } = renderEndpointForm("create", { clusters: [cluster] });

      setValues(result, {
        "spec.cluster": cluster.metadata.name,
        "spec.replicas.num": replicas,
        "spec.resources": resources,
      });

      await waitFor(() => expect(result.current.submitBlocked).toBe(true));
      expect(shownMessages()).toEqual(shown);
    },
  );

  it.each([
    { cpuOnly: true, replicas: 2, cpu: [20, 10, 10], memory: [96, 48, 48] },
    { cpuOnly: false, replicas: 1, cpu: [12, 2, 10], memory: [176, 128, 48] },
  ])(
    "accepts a placeable request without native range overflow (CPU-only: $cpuOnly)",
    ({ cpuOnly, replicas, cpu, memory }) => {
      const cluster = plainGpuCluster({ allFree: true, cpu, memory });
      const { result } = renderEndpointForm("create", { clusters: [cluster] });
      setValues(result, {
        "spec.cluster": "plain-gpu",
        "spec.replicas.num": replicas,
        "spec.resources": cpuOnly
          ? { cpu: 6, memory: 8, gpu: 0, accelerator: null }
          : formResources({ cpu: 6, memory: 8 }),
      });
      expect(result.current.submitBlocked).toBe(false);
      for (const name of ["common.fields.cpu", "endpoints.fields.memoryGb"]) {
        expect(
          (screen.getByRole("spinbutton", { name }) as HTMLInputElement)
            .validity.rangeOverflow,
        ).toBe(false);
      }
    },
  );

  it("recomputes the verdict when a new cluster snapshot replaces the previous one", () => {
    const free = plainGpuCluster({ allFree: true });
    const busy = structuredClone(free);
    for (const node of Object.values(
      busy.status!.resource_info!.node_resources!,
    )) {
      node.devices![0].available = { memory_mib: 0, core_units: 0 };
    }
    const { result } = renderEndpointForm("create", { clusters: [free] });
    const request = formResources();
    setValues(result, {
      "spec.cluster": free.metadata.name,
      "spec.resources": request,
    });
    expect(result.current.submitBlocked).toBe(false);
    mockLists({ clusters: [busy] });
    setValues(result, { "spec.resources": { ...request } });
    expect(result.current.submitBlocked).toBe(true);
    mockLists({ clusters: [free] });
    setValues(result, { "spec.resources": { ...request } });
    expect(result.current.submitBlocked).toBe(false);
  });

  it("rejects an empty cache candidate set without falling back to cluster totals", () => {
    const cluster = plainGpuCluster({ cacheNodes: [], allFree: true });
    const { result } = renderEndpointForm("create", { clusters: [cluster] });
    setValues(result, {
      "spec.cluster": "plain-gpu",
      "spec.resources": formResources(),
      "spec.kv_cache": { provider: "zcache", options: { timeout_seconds: 2 } },
    });
    expect(result.current.submitBlocked).toBe(true);
  });

  describe("while editing, counts what the endpoint already holds", () => {
    it("does not credit an edit when status resources are absent", async () => {
      refineForm.queryData = {
        metadata: metadata("full-card"),
        spec: {
          cluster: "vgpu",
          replicas: { num: 1 },
          resources: backendResources(),
        },
        status: null,
      };
      const { result } = renderEndpointForm("edit", {
        clusters: [vgpuCluster()],
      });
      setValues(result, {
        "spec.cluster": "vgpu",
        "spec.resources": formResources(),
      });

      await waitFor(() => expect(currentRequest()).toContain("1.0 / 0.0"));
      expect(result.current.submitBlocked).toBe(true);

      setValues(result, { "spec.resources.gpu": 2 });
      await screen.findByText(
        /^endpoints\.messages\.fullGpuCardCapacityInsufficient/,
      );
    });

    it.each([
      { state: "absent", status: null, cpu: 4, blocked: true },
      { state: "empty", status: { resources: {} }, cpu: 4, blocked: true },
      // Static-node clusters report no placement for CPU-only replicas.
      {
        state: "running without placement",
        status: { phase: "Running" },
        cpu: 4,
        blocked: false,
      },
      {
        state: "running without placement and larger new request",
        status: { phase: "Running" },
        cpu: 5,
        blocked: true,
      },
      {
        state: "allocated",
        status: { resources: { replicas: [allocation("node-a")] } },
        cpu: 4,
        blocked: false,
      },
      {
        state: "allocated with larger new request",
        status: { resources: { replicas: [allocation("node-a")] } },
        cpu: 5,
        blocked: true,
      },
    ])(
      "prechecks a CPU-only edit with $state status data",
      ({ status, cpu, blocked }) => {
        const cluster = plainGpuCluster({ cpu: [0, 0, 0], memory: [0, 0, 0] });
        refineForm.queryData = {
          metadata: metadata("cpu-only-edit"),
          spec: {
            cluster: "plain-gpu",
            replicas: { num: 1 },
            resources: { cpu: "4", memory: "8", gpu: "0", accelerator: null },
          },
          status,
        };
        const { result } = renderEndpointForm("edit", { clusters: [cluster] });
        setValues(result, {
          "spec.cluster": "plain-gpu",
          "spec.replicas.num": 1,
          "spec.resources": { cpu, memory: 8, gpu: 0, accelerator: null },
        });
        expect(result.current.submitBlocked).toBe(blocked);
      },
    );

    it("prechecks an unchanged vGPU allocation and a scale-out on the restored device", async () => {
      const card = { memory_mib: 4096, core_percent: 40 };
      const cluster = structuredClone(oneUsableCardCluster);
      cluster.status!.resource_info!.node_resources!["node-a"]
        .devices![0].available = { memory_mib: 7168, core_units: 20 };
      refineForm.queryData = {
        metadata: metadata("shared-card"),
        spec: {
          cluster: "one-usable-card",
          replicas: { num: 2 },
          resources: backendResources({ virtualization: card }),
        },
        status: {
          resources: {
            replicas: [
              allocation("node-a", "GPU-a", 4096, 40),
              { ...allocation("node-a", "GPU-a", 4096, 40), instance_id: "b" },
            ],
          },
        },
      };
      const { result } = renderEndpointForm("edit", { clusters: [cluster] });
      setValues(result, {
        "spec.cluster": "one-usable-card",
        "spec.replicas.num": 2,
        "spec.resources": formResources({ virtualization: card }),
      });
      expect(result.current.submitBlocked).toBe(false);
      expect(currentRequest()).toContain("1.0 / 1.0");
      expect(
        result.current.reviewContext.clusterCapacity?.find(
          (metric) => metric.key === "cards",
        ),
      ).toMatchObject({ requested: 1, available: 1 });
      setValues(result, { "spec.replicas.num": 3 });
      expect(result.current.submitBlocked).toBe(true);
      screen.getByText("endpoints.messages.vgpuResourcesInsufficient");
    });

    it("does not reuse a product summary without device allocations", async () => {
      const card = { memory_mib: 8192, core_percent: 50 };
      refineForm.queryData = {
        metadata: metadata("summary-only"),
        spec: {
          cluster: "vgpu-aggregate",
          replicas: { num: 1 },
          resources: backendResources({ virtualization: card }),
        },
        status: {
          resources: {
            summary: {
              products: { [T4]: { memory_mib: 8192, core_units: 50 } },
            },
          },
        },
      };
      const { result } = renderEndpointForm("edit", {
        clusters: [vgpuAggregateCluster],
      });
      setValues(result, {
        "spec.cluster": "vgpu-aggregate",
        "spec.resources.gpu": 2,
      });

      await waitFor(() => expect(currentRequest()).toContain("2.0 / 1.0"));
      expect(result.current.submitBlocked).toBe(true);

      setValues(result, { "spec.resources.gpu": 3 });

      await waitFor(() => expect(currentRequest()).toContain("3.0 / 1.0"));
      screen.getByText("endpoints.messages.vgpuResourcesInsufficient");
    });

    it("restores saved CPU and memory for unchanged replicas before prechecking an edit", () => {
      const cluster = plainGpuCluster({ cpu: [0, 0, 0], memory: [0, 0, 0] });
      for (const node of Object.values(
        cluster.status!.resource_info!.node_resources!,
      )) {
        node.devices![0].available = { memory_mib: 0, core_units: 0 };
      }
      refineForm.queryData = {
        metadata: metadata("allocated"),
        spec: {
          cluster: "plain-gpu",
          replicas: { num: 2 },
          resources: backendResources({ cpu: 4, memory: 8 }),
        },
        status: {
          resources: {
            replicas: [
              allocation("node-a", "GPU-free", 15360, 100),
              allocation("node-b", "GPU-used", 15360, 100),
            ],
          },
        },
      };
      const { result } = renderEndpointForm("edit", { clusters: [cluster] });
      setValues(result, {
        "spec.cluster": "plain-gpu",
        "spec.replicas.num": 2,
        "spec.resources": formResources({ cpu: 4, memory: 8 }),
      });
      expect(result.current.submitBlocked).toBe(false);
      setValues(result, { "spec.resources.cpu": 5 });
      expect(result.current.submitBlocked).toBe(true);
    });

    // 12 CPUs fit only with the endpoint's own 4 back on node-a.
    it.each([
      {
        cachePool: undefined,
        recordedReplicas: 2,
        on: ["node-a"],
        blocked: false,
      },
      {
        cachePool: ["node-a"],
        recordedReplicas: 1,
        on: ["node-a"],
        blocked: false,
      },
      {
        cachePool: ["node-a"],
        recordedReplicas: 1,
        on: ["node-b"],
        blocked: true,
      },
      {
        cachePool: ["node-a"],
        recordedReplicas: 2,
        on: ["node-a", "node-b"],
        blocked: false,
      },
    ])(
      "credits CPU held on $on with cache pool $cachePool: blocked $blocked",
      async ({ cachePool, recordedReplicas, on, blocked }) => {
        refineForm.queryData = {
          metadata: metadata("cpu-edit"),
          spec: {
            cluster: "plain-gpu",
            replicas: { num: recordedReplicas },
            resources: backendResources({ cpu: 4 }),
          },
          status: {
            resources: { replicas: on.map((node) => allocation(node)) },
          },
        };
        const { result } = renderEndpointForm("edit", {
          clusters: [plainGpuCluster({ cacheNodes: cachePool })],
        });

        setValues(result, {
          "spec.cluster": "plain-gpu",
          ...(cachePool && {
            "spec.kv_cache": {
              provider: "zcache",
              options: { timeout_seconds: 2 },
            },
          }),
          "spec.replicas.num": 1,
          "spec.resources": formResources({ cpu: 12 }),
        });

        await waitFor(() => expect(result.current.submitBlocked).toBe(blocked));
      },
    );
  });
});

describe("submit transform", () => {
  it("submits backend-compatible flat vGPU resource keys", async () => {
    const { result } = renderEndpointForm("edit");
    const virtualization = { memory_mib: 8192, core_percent: 50 };
    setValues(result, {
      "metadata.name": "vgpu-endpoint",
      "spec.resources": formResources({ virtualization }),
    });

    const submitted = await submit(result);

    expect(submitted.spec.resources).toEqual(
      backendResources({ virtualization }),
    );
  });

  it("submits JSON object engine_args as structured values", async () => {
    const { result } = renderEndpointForm("edit");
    setValues(result, {
      "metadata.name": "json-args",
      "spec.variables.engine_args": {
        speculative_config: '{"method":"mtp","nested":{"enabled":true}}',
        max_model_len: "4096",
      },
    });

    const submitted = await submit(result);

    expect(submitted.spec.variables.engine_args).toEqual({
      speculative_config: { method: "mtp", nested: { enabled: true } },
      max_model_len: "4096",
    });
  });
});

describe("catalog selection", () => {
  it("applies the catalog's values", async () => {
    const { result } = renderEndpointForm();

    selectCatalog("vllm-llama");

    await waitFor(() =>
      expect(result.current.form.getValues().spec).toMatchObject({
        model: {
          name: "llama-3",
          version: "1.0",
          registry: "hf",
          file: "model.bin",
        },
        engine: { engine: "vllm", version: "0.6.0" },
        resources: { cpu: "4", memory: "8" },
        replicas: { num: 2 },
        deployment_options: { scheduler: { type: "roundrobin" } },
      }),
    );
  });

  it("falls back to defaults for what the next catalog leaves out", async () => {
    const { result } = renderEndpointForm();
    selectCatalog("vllm-llama");
    await waitFor(() =>
      expect(fieldValue(result, "spec.replicas.num")).toBe(2),
    );

    selectCatalog("llama-cpp-basic");

    await waitFor(() =>
      expect(result.current.form.getValues().spec).toMatchObject({
        resources: { cpu: "0", memory: "0", gpu: "0" },
        replicas: { num: 1 },
        model: { name: "tiny-model" },
        engine: { engine: "llama-cpp" },
      }),
    );
  });

  describe("deployed from a catalog card", () => {
    beforeEach(() => {
      window.location.hash = "#/default/endpoints/create?model_catalog=1";
    });
    afterEach(() => {
      window.location.hash = "";
    });

    it("preselects the catalog as this visit fetched it, not the cached copy", () => {
      const saved = (num: number) => ({
        ...catalogA,
        spec: { ...catalogA.spec, replicas: { num } },
      });
      const { result } = renderEndpointForm("create", {
        catalogs: [saved(2)],
        fetchedAfterMount: false,
      });
      expect(fieldValue(result, "spec.replicas.num")).toBe(1);

      mockLists({ catalogs: [saved(3)] });
      setValues(result, { "metadata.workspace": "default" });

      expect(fieldValue(result, "spec.replicas.num")).toBe(3);
    });
  });
});

describe("validation", () => {
  it("defaults the scheduler type and requires one", async () => {
    const { result } = renderEndpointForm();
    expect(fieldValue(result, "spec.deployment_options.scheduler.type")).toBe(
      "consistent_hash",
    );

    setValues(result, { "spec.deployment_options.scheduler.type": "" });
    await validate(result);

    expect(
      formError(result, "spec.deployment_options.scheduler.type"),
    ).toMatchObject({ message: "endpoints.messages.schedulerTypeRequired" });
  });

  it.each([
    { workspace: "_all_", error: true },
    { workspace: "ws-alpha", error: false },
  ])("workspace $workspace -> error: $error", async ({ workspace, error }) => {
    vi.mocked(useWorkspace).mockReturnValue({ current: workspace } as never);
    const { result } = renderEndpointForm();

    await validate(result, "metadata.workspace");

    expect(
      screen.queryByText("common.validation.workspaceRequired") !== null,
    ).toBe(error);
  });

  it.each([
    { gpu: 1.5, cluster: "kubernetes", error: true },
    { gpu: 0, cluster: "kubernetes", error: false },
    { gpu: 2, cluster: "kubernetes", error: false },
    { gpu: 1.5, cluster: "ssh", error: true },
    { gpu: 0.5, cluster: "ssh", error: false },
    { gpu: 0.15, cluster: "ssh", error: true },
  ])(
    "GPU count $gpu on $cluster -> error: $error",
    async ({ gpu, cluster, error }) => {
      const { result } = renderEndpointForm("create", {
        clusters: [plainGpuCluster({ name: cluster, type: cluster })],
      });
      setValues(result, {
        "spec.cluster": cluster,
        "spec.resources": formResources({ cpu: 1, memory: 4, gpu }),
      });

      await validate(result, "spec.resources.gpu");

      const message =
        cluster === "ssh"
          ? "endpoints.messages.gpuCountPrecisionSsh"
          : "endpoints.messages.gpuCountPrecisionK8s";
      expect(screen.queryByText(message) !== null).toBe(error);
    },
  );

  it.each([
    { type: "nvidia_gpu", error: false },
    { type: "amd_gpu", error: true },
  ])(
    "accelerator $type for an engine shipping nvidia_gpu -> runtime error: $error",
    async ({ type, error }) => {
      const engine = {
        metadata: metadata("vllm"),
        spec: {
          versions: [
            { version: "v1", values_schema: {}, images: { nvidia_gpu: {} } },
          ],
          supported_tasks: ["text-generation"],
        },
      };
      const { result } = renderEndpointForm("create", { engines: [engine] });
      setValues(result, {
        "spec.engine": { engine: "vllm", version: "v1" },
        "spec.resources.accelerator": { type, product: T4 },
      });

      await validate(result, runtimeEngineAcceleratorConflictPath);

      const conflict = formError(result, runtimeEngineAcceleratorConflictPath);
      expect(Boolean(conflict)).toBe(error);
      if (error) {
        expect(conflict?.message).toMatch(
          /^endpoints\.messages\.engineAcceleratorConflict:/,
        );
        screen.getByTestId("endpoint-engine-accelerator-conflict");
      }
      expect(formError(result, "spec.engine")).toBeUndefined();
      expect(formError(result, "spec.engine.version")).toBeUndefined();
      expect(formError(result, "spec.resources.accelerator")).toBeUndefined();
      expect(fieldValue(result, "spec.resources.accelerator")).toEqual({
        type,
        product: T4,
      });
    },
  );

  // The existence check reads an exact-name lookup, not whatever page the
  // dropdown last fetched. Its result arrives after the form has rendered, so
  // re-validating on it must not loop: the Refine form wrapper is a new object
  // on every render.
  describe("model existence", () => {
    // Routes by search term: the dropdown list stays empty while the
    // exact-name lookup is controlled. A null page is "no answer yet".
    function mockExistenceLookup(found: { name: string }[] | null) {
      vi.mocked(useRegistryModels).mockImplementation(((opts: {
        search?: string;
      }) =>
        opts.search === "llama-3" && found
          ? registryModelsResult(found, { models: found, total: found.length })
          : registryModelsResult()) as unknown as typeof useRegistryModels);
    }

    it.each([
      {
        source: "catalog",
        choose: () => selectCatalog("vllm-llama"),
      },
      {
        source: "registry",
        choose: (result: Rendered) =>
          setValues(result, {
            "spec.model.registry": "hf",
            "spec.model.name": "llama-3",
          }),
      },
    ])(
      "$source: flags a model the lookup does not find on the model name, without further input",
      async ({ choose }) => {
        mockExistenceLookup([{ name: "some-other-model" }]);
        const { result } = renderEndpointForm();

        choose(result);

        await within(screen.getByTestId("field-spec.model.name")).findByText(
          "endpoints.messages.modelNotFoundInRegistry",
        );
      },
    );

    it.each([
      { case: "the lookup finds the model", found: [{ name: "llama-3" }] },
      { case: "the lookup has not answered", found: null },
    ])("accepts the model when $case", async ({ found }) => {
      mockExistenceLookup(found);
      const { result } = renderEndpointForm();
      selectCatalog("vllm-llama");

      await validate(result);

      expect(
        screen.queryByText("endpoints.messages.modelNotFoundInRegistry"),
      ).toBeNull();
    });
  });
});

describe("KV cache on a cluster that cannot serve it", () => {
  it.each([
    {
      cache: { provider: "zcache", options: { timeout_seconds: 5 } },
      error: true,
    },
    { cache: null, error: false },
  ])("kv_cache $cache -> error: $error", async ({ cache, error }) => {
    const { result } = renderEndpointForm("edit", {
      clusters: [plainGpuCluster()],
    });
    setValues(result, {
      "metadata.name": "cached",
      "spec.cluster": "plain-gpu",
      "spec.kv_cache": cache,
    });

    await validate(result);

    expect(formError(result, "spec.kv_cache")?.message).toBe(
      error ? "endpoints.kvCacheSettings.requirements" : undefined,
    );
    expect(
      screen.queryByText("endpoints.kvCacheSettings.requirements") !== null,
    ).toBe(error);
  });
});

it("rejects a KV cache timeout outside 0.1 to 60 seconds", async () => {
  const { result } = renderEndpointForm("edit", {
    clusters: [plainGpuCluster()],
  });
  setValues(result, {
    "metadata.name": "cached",
    "spec.cluster": "plain-gpu",
    "spec.kv_cache": { provider: "zcache", options: { timeout_seconds: 61 } },
  });

  await validate(result);

  expect(
    formError(result, "spec.kv_cache.options.timeout_seconds")?.message,
  ).toBe("endpoints.kvCacheSettings.invalidTimeout");
});

describe("catalog accelerator compatibility", () => {
  const catalogWithAccelerator = (product: string) => ({
    ...catalogA,
    id: 4,
    metadata: { name: "catalog-with-accelerator" },
    spec: {
      ...catalogA.spec,
      resources: {
        ...catalogA.spec.resources,
        accelerator: { type: "nvidia_gpu", product },
      },
    },
  });

  it("clears a catalog accelerator the cluster lacks and warns once another is chosen", async () => {
    const { result } = renderEndpointForm("create", {
      catalogs: [catalogWithAccelerator("H100")],
      clusters: [plainGpuCluster()],
    });
    selectCatalog("catalog-with-accelerator");
    setValues(result, { "spec.cluster": "plain-gpu" });

    await waitFor(() =>
      expect(fieldValue(result, "spec.resources.accelerator")).toBeNull(),
    );
    expect(
      screen.queryByText(
        "endpoints.messages.catalogAcceleratorCompatibilityUnverified",
      ),
    ).toBeNull();

    openCombobox("spec.resources.accelerator");
    fireEvent.click(screen.getByRole("option", { name: /Tesla-T4/ }));

    await screen.findByText(
      "endpoints.messages.catalogAcceleratorCompatibilityUnverified",
    );
    expect(fieldValue(result, "spec.resources.accelerator")).toEqual({
      type: "nvidia_gpu",
      product: T4,
    });
  });

  it("shows a catalog product alias as the cluster's option", async () => {
    const { result } = renderEndpointForm("create", {
      catalogs: [catalogWithAccelerator("T4")],
      clusters: [plainGpuCluster()],
    });
    selectCatalog("catalog-with-accelerator");
    setValues(result, { "spec.cluster": "plain-gpu" });

    const picker = within(
      screen.getByTestId("field-spec.resources.accelerator"),
    ).getByRole("combobox");
    await within(picker).findByText(
      `clusters.acceleratorTypes.nvidia_gpu - ${T4}`,
    );
  });
});

describe("unverified accelerator fallback", () => {
  // The recipe's hardware-verified list is advice: when none of its GPUs are
  // in the cluster, the picker falls back to every accelerator with a notice.
  const verifiedRecipe = (verified: string) =>
    recipeCatalog({
      annotations: { "recipe.vllm.ai/hardware-verified": verified },
      variant: { vram_minimum_gb: 4 },
    });

  it.each([
    { verified: "H100", notice: true },
    { verified: "T4", notice: false },
  ])(
    "verified $verified: picker usable, notice $notice",
    ({ verified, notice }) => {
      const { result } = renderEndpointForm("create", {
        catalogs: [catalogA, verifiedRecipe(verified)],
        clusters: [plainGpuCluster()],
      });
      selectCatalog("recipe-mc");
      setValues(result, { "spec.cluster": "plain-gpu" });

      // The combobox is disabled whenever it has no options.
      const trigger = screen
        .getByTestId("field-spec.resources.accelerator")
        .querySelector('button[role="combobox"]') as HTMLButtonElement;
      expect(trigger.disabled).toBe(false);
      expect(
        screen.queryByTestId("endpoint-accelerator-unverified-notice") !== null,
      ).toBe(notice);
    },
  );

  it("shows no notice on a cluster without accelerators", () => {
    const { result } = renderEndpointForm("create", {
      catalogs: [catalogA, verifiedRecipe("H100")],
      clusters: [noResourceCluster],
    });
    selectCatalog("recipe-mc");
    setValues(result, { "spec.cluster": "no-resources" });

    expect(
      screen.queryByTestId("endpoint-accelerator-unverified-notice"),
    ).toBeNull();
  });
});

describe("validated accelerators are ranked, not filtered", () => {
  const optionsFor = (verified: string) => {
    const { result } = renderEndpointForm("create", {
      catalogs: [
        catalogA,
        recipeCatalog({
          annotations: { "recipe.vllm.ai/hardware-verified": verified },
        }),
      ],
      clusters: [plainGpuCluster({ extraProducts: { "A100-SXM4": 1 } })],
    });
    selectCatalog("recipe-mc");
    setValues(result, { "spec.cluster": "plain-gpu" });
    openCombobox("spec.resources.accelerator");
    return screen
      .getAllByRole("option")
      .map((option) => option.textContent ?? "");
  };

  it("offers the cards the recipe does not name, ranked below the ones it does", () => {
    const labels = optionsFor("T4");

    expect(labels.findIndex((label) => label.includes("T4"))).toBeLessThan(
      labels.findIndex((label) => label.includes("A100")),
    );
  });

  it("marks the ones the recipe names, and only those", () => {
    const labels = optionsFor("T4");
    const marked = (product: string) =>
      labels
        .find((label) => label.includes(product))
        ?.includes("endpoints.recipe.verifiedAccelerator");

    expect(marked("T4")).toBe(true);
    expect(marked("A100")).toBe(false);
  });
});

describe("what the chosen registry costs at deploy time", () => {
  it.each([
    {
      case: "public",
      registries: [{ visibility: "public" }],
      shown: "endpoint-runtime-download-hint",
    },
    { case: "private", registries: [{ visibility: "private" }], shown: null },
    // visibility is a computed field: a request that drops
    // MODEL_REGISTRY_SELECT gets undefined, which must not read as local.
    {
      case: "unstated",
      registries: [{}],
      shown: "endpoint-runtime-download-unknown",
    },
    { case: "not loaded yet", registries: [], shown: null },
  ])("$case registry -> $shown", ({ registries, shown }) => {
    const { result } = renderEndpointForm("create", {
      registries: registries.map((registry) => ({
        metadata: { name: "reg" },
        ...registry,
      })),
    });

    setValues(result, { "spec.model.registry": "reg" });

    for (const testId of [
      "endpoint-runtime-download-hint",
      "endpoint-runtime-download-unknown",
    ]) {
      expect(screen.queryByTestId(testId) !== null).toBe(testId === shown);
    }
  });
});

describe("engines that need no model spec", () => {
  const modelFieldLabels = [
    "endpoints.fields.modelRegistry",
    "endpoints.fields.modelName",
    "endpoints.fields.modelVersion",
    "endpoints.fields.modelFile",
    "endpoints.fields.taskType",
  ];
  const lists = {
    catalogs: [],
    registries: [{ metadata: { name: "mine" } }],
    engines: [engineRef("flex"), engineRef("vllm")],
  };

  it.each([
    { engine: "flex", shown: false },
    { engine: "vllm", shown: true },
  ])("$engine: model fields shown $shown", async ({ engine, shown }) => {
    const { result } = renderEndpointForm("create", lists);

    setValues(result, { "spec.engine": { engine, version: "v1" } });
    await waitFor(() => {
      if (shown) {
        const toggle = screen.queryByTestId("model-optional-fields-toggle");
        if (toggle) fireEvent.click(toggle);
      }
    });

    for (const label of modelFieldLabels) {
      expect(screen.queryByText(label) !== null).toBe(shown);
    }
    screen.getByText("endpoints.fields.replicas");
  });

  // With the fields hidden there is nothing to flag and nothing the user could
  // fix, so a registry the workspace lacks must not block Save.
  it.each([
    { engine: "flex", flagged: false },
    { engine: "vllm", flagged: true },
  ])(
    "$engine: flags a registry the workspace lacks $flagged",
    async ({ engine, flagged }) => {
      const { result } = renderEndpointForm("create", lists);
      setValues(result, {
        "spec.engine": { engine, version: "v1" },
        "spec.model.registry": "huggingface",
      });

      await validate(result);

      expect(formError(result, "spec.model.registry") !== undefined).toBe(
        flagged,
      );
      expect(formError(result, "-model-catalog")).toBeUndefined();
    },
  );

  it("submits no model beyond the task the engine set", async () => {
    const { result } = renderEndpointForm("create", lists);
    setValues(result, {
      "spec.engine": { engine: "flex", version: "v1" },
      "spec.model": {
        registry: "huggingface",
        name: "Qwen/Qwen2.5-0.5B-Instruct",
        version: "main",
        file: "",
        task: "text-generation",
        info: null,
      },
    });

    const submitted = await submit(result);

    expect(submitted.spec.model).toEqual({
      ...defaultEndpointSpec.model,
      task: "text-generation",
    });
  });
});

describe("model picker", () => {
  const qwen = (alias?: string) => ({
    name: "Qwen/Qwen3-8B",
    versions: [{ name: "v2", creation_time: "", ...(alias && { alias }) }],
  });

  async function pickModel(result: Rendered, option: string) {
    setValues(result, { "spec.model.registry": "hf" });
    await act(async () => {
      openCombobox("spec.model.name");
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("option", { name: option }));
    });
  }

  // Renaming the alias later must leave the endpoint pointing where it was.
  it("labels a model by its alias but submits the physical name", async () => {
    vi.mocked(useRegistryModels).mockReturnValue(
      registryModelsResult([qwen("qwen-chat")]),
    );
    const { result } = renderEndpointForm("create", {
      registries: [{ metadata: { name: "hf" } }],
    });

    await pickModel(result, "qwen-chat");

    expect(fieldValue(result, "spec.model.name")).toBe("Qwen/Qwen3-8B");
    expect(fieldValue(result, "spec.model.version")).toBe("");
  });

  // The controller's field belongs to the combobox alone: a wrapper around it
  // would take the search box's keystrokes as changes to the model name.
  it("keeps the search term out of the model name when picking a model that is not on the first page", async () => {
    const deep = "tc6-a-24-20260830230732";
    const firstPage = Array.from({ length: 20 }, (_, index) => ({
      name: `tc6-a-${String(index).padStart(2, "0")}-20260830230732`,
      versions: [{ name: "v1", creation_time: "" }],
    }));
    vi.mocked(useRegistryModels).mockImplementation(((opts: {
      search?: string;
    }) => {
      const models = opts.search
        ? [{ name: deep, versions: [] }, ...firstPage].filter((model) =>
            model.name.includes(opts.search as string),
          )
        : firstPage;
      return registryModelsResult(models, {
        models,
        total: models.length,
        limit: 20,
        freshness: null,
      });
    }) as unknown as typeof useRegistryModels);
    const { result } = renderEndpointForm("create", {
      registries: [{ metadata: { name: "hf" } }],
    });
    setValues(result, { "spec.model.registry": "hf" });
    await act(async () => {
      openCombobox("spec.model.name");
    });

    // With the exact name searched, the option reads as the current value and
    // clicking it would unselect.
    await act(async () => {
      fireEvent.change(
        document.querySelector("input[cmdk-input]") as HTMLInputElement,
        { target: { value: deep } },
      );
    });
    expect(fieldValue(result, "spec.model.name")).toBe("");

    await act(async () => {
      fireEvent.click(screen.getByRole("option", { name: deep }));
    });
    expect(fieldValue(result, "spec.model.name")).toBe(deep);
  });

  describe("static parameters", () => {
    it("fills them in from the detail read when a model is picked", async () => {
      vi.mocked(useRegistryModels).mockReturnValue(
        registryModelsResult([qwen()]),
      );
      vi.mocked(useRegistryModelVersion).mockReturnValue(
        modelVersionResult({
          name: "v2",
          creation_time: "",
          info: { parameter_count: "8B", num_hidden_layers: 36 },
        }),
      );
      const { result } = renderEndpointForm("create", {
        registries: [{ metadata: { name: "hf" } }],
      });

      await pickModel(result, "Qwen/Qwen3-8B");

      expect(fieldValue(result, "spec.model.info")).toEqual({
        parameter_count: "8B",
        num_hidden_layers: 36,
      });
    });

    // The previous model's numbers must not stay while the new read is in
    // flight, and a read that fails settles with nothing.
    it.each([
      { case: "in flight", read: modelVersionResult(null, true) },
      { case: "empty", read: modelVersionResult() },
    ])("clears them while the detail read is $case", async ({ read }) => {
      vi.mocked(useRegistryModels).mockReturnValue(
        registryModelsResult([qwen()]),
      );
      vi.mocked(useRegistryModelVersion).mockReturnValue(read);
      const { result } = renderEndpointForm("create", {
        registries: [{ metadata: { name: "hf" } }],
      });
      setValues(result, { "spec.model.info": { parameter_count: "72B" } });

      await pickModel(result, "Qwen/Qwen3-8B");

      expect(fieldValue(result, "spec.model.info")).toBeNull();
    });
  });

  describe("registry change", () => {
    const lists = {
      registries: [
        { metadata: { name: "old" }, status: { phase: "Connected" } },
        { metadata: { name: "new" }, status: { phase: "Connected" } },
      ],
    };

    function mockExactModelLookup(
      answer: "found" | "missing" | "unresolved",
      looked = "shared-model",
    ) {
      vi.mocked(useRegistryModels).mockImplementation(((opts: {
        search?: string;
      }) => {
        if (opts.search !== looked) return registryModelsResult();
        if (answer === "unresolved") return registryModelsResult();
        const models =
          answer === "found"
            ? [{ name: "shared-model", versions: [] }]
            : [{ name: "another-model", versions: [] }];
        return registryModelsResult(models, {
          models,
          total: models.length,
          limit: 20,
          freshness: null,
        });
      }) as unknown as typeof useRegistryModels);
    }

    it.each([
      { answer: "found" as const, expected: "shared-model" },
      { answer: "missing" as const, expected: "" },
      { answer: "unresolved" as const, expected: "shared-model" },
    ])(
      "keeps or clears the selected model after registry lookup is $answer",
      async ({ answer, expected }) => {
        mockExactModelLookup(answer);
        const { result } = renderEndpointForm("create", lists);
        setValues(result, {
          "spec.model": {
            registry: "old",
            name: "shared-model",
            version: "v1",
            file: "*.safetensors",
            task: "text-generation",
            info: { parameter_count: "27B" },
          },
        });

        await act(async () => {
          openCombobox("spec.model.registry");
        });
        await act(async () => {
          fireEvent.click(await screen.findByRole("option", { name: "new" }));
        });

        await waitFor(() => {
          expect(fieldValue(result, "spec.model.registry")).toBe("new");
          expect(fieldValue(result, "spec.model.name")).toBe(expected);
        });
        expect(fieldValue(result, "spec.model.version")).toBe("");
        expect(fieldValue(result, "spec.model.file")).toBe("");
        expect(fieldValue(result, "spec.model.info")).toBeNull();
        expect(formError(result, "spec.model.registry")).toBeUndefined();
      },
    );

    it("ignores a pending registry lookup after another path changes the model", async () => {
      mockExactModelLookup("missing", "manually-selected-model");
      const { result } = renderEndpointForm("create", lists);
      setValues(result, {
        "spec.model": {
          registry: "old",
          name: "shared-model",
          task: "text-generation",
        },
      });

      await act(async () => {
        openCombobox("spec.model.registry");
      });
      await act(async () => {
        fireEvent.click(await screen.findByRole("option", { name: "new" }));
      });
      await waitFor(() =>
        expect(fieldValue(result, "spec.model.registry")).toBe("new"),
      );

      setValues(result, { "spec.model.name": "manually-selected-model" });

      await waitFor(() => {
        expect(fieldValue(result, "spec.model.name")).toBe(
          "manually-selected-model",
        );
      });
    });
  });
});

describe("registry choice", () => {
  const lists = {
    registries: [
      { metadata: { name: "live" }, status: { phase: "Connected" } },
      { metadata: { name: "down" }, status: { phase: "Failed" } },
    ],
  };

  // Removing an unreachable registry would leave the user looking for one
  // they know they created.
  it.each([
    { registry: "live", chosen: "live" },
    { registry: "down", chosen: "" },
  ])(
    "offers $registry and picking it chooses $chosen",
    async ({ registry, chosen }) => {
      const { result } = renderEndpointForm("create", lists);
      await act(async () => {
        openCombobox("spec.model.registry");
      });
      const option = screen
        .getAllByRole("option")
        .find((candidate) => candidate.textContent?.startsWith(registry));
      if (!option) throw new Error(`${registry} missing from the list`);

      await act(async () => {
        fireEvent.click(option);
      });

      expect(fieldValue(result, "spec.model.registry")).toBe(chosen);
    },
  );

  it.each([
    { registry: "someone-elses", flagged: true },
    { registry: "mine", flagged: false },
  ])(
    "flags a registry the workspace lacks: $registry -> $flagged",
    async ({ registry, flagged }) => {
      const { result } = renderEndpointForm("create", {
        registries: [{ metadata: { name: "mine" } }],
      });
      setValues(result, { "spec.model.registry": registry });
      // A separate pass: the resolver closes over the previous render's value.
      await validate(result);

      const error = formError(result, "spec.model.registry");
      if (flagged) {
        expect(error?.message).toMatch(
          /^endpoints\.messages\.modelRegistryNotInWorkspace/,
        );
      } else {
        expect(error).toBeUndefined();
      }
    },
  );
});

describe("what a deploy came from is recorded on the endpoint", () => {
  const lists = {
    catalogs: [catalogA, recipeCatalog()],
    clusters: [noResourceCluster],
  };

  it.each([
    { catalog: "recipe-mc", variant: "default" },
    { catalog: "vllm-llama", variant: undefined },
  ])(
    "names catalog $catalog and variant $variant",
    async ({ catalog, variant }) => {
      const { result } = renderEndpointForm("create", lists);
      selectCatalog(catalog);

      const { annotations } = (await submit(result)).metadata;

      expect(annotations["neutree.ai/model-catalog"]).toBe(catalog);
      expect(annotations["neutree.ai/model-catalog-variant"]).toBe(variant);
    },
  );

  it("records nothing when the endpoint was not deployed from a catalog", async () => {
    const { result } = renderEndpointForm("create", lists);

    const submitted = await submit(result);

    expect(
      submitted.metadata.annotations?.["neutree.ai/model-catalog"],
    ).toBeUndefined();
  });
});

describe("recipe catalogs", () => {
  const renderRecipe = (recipe = recipeCatalog(), registries?: unknown[]) => {
    const rendered = renderEndpointForm("create", {
      catalogs: [catalogA, recipe],
      clusters: [noResourceCluster],
      registries,
    });
    selectCatalog(recipe.metadata.name);
    return rendered;
  };

  // A catalog refetch is a change with no variant or feature event attached.
  it("re-composes the form when the selected catalog's data refetches", () => {
    const { result } = renderRecipe();
    expect(fieldValue(result, "spec.model.name")).toBe("org/recipe-model");

    mockLists({
      catalogs: [
        catalogA,
        recipeCatalog({
          model: { name: "org/local-recipe-model", registry: "local" },
        }),
      ],
      clusters: [noResourceCluster],
    });
    // Any watched change re-renders the hook with the refetched list.
    setValues(result, { "metadata.workspace": "default" });

    expect(fieldValue(result, "spec.model.name")).toBe(
      "org/local-recipe-model",
    );
    expect(fieldValue(result, "spec.model.registry")).toBe("local");
  });

  describe("model metadata", () => {
    // The estimate reads the form's copy of the model metadata, and that copy
    // is submitted, so a catalog stating none must clear the last one's.
    it.each([
      { next: undefined, info: null },
      { next: { parameter_count: "8B" }, info: { parameter_count: "8B" } },
    ])(
      "switching to a catalog stating $next leaves $info",
      ({ next, info }) => {
        const first = recipeCatalog({
          id: 91,
          name: "first",
          model: { name: "a", info: { parameter_count: "35B" } },
        });
        const second = recipeCatalog({
          id: 92,
          name: "second",
          model: { name: "b", ...(next && { info: next }) },
        });
        const { result } = renderEndpointForm("create", {
          catalogs: [first, second],
          clusters: [noResourceCluster],
        });

        selectCatalog("first");
        expect(fieldValue(result, "spec.model.info")).toEqual({
          parameter_count: "35B",
        });
        selectCatalog("second");

        expect(fieldValue(result, "spec.model.info")).toEqual(info);
      },
    );
  });
});

describe("the weights estimate", () => {
  const checkpointShape = {
    num_hidden_layers: 32,
    num_key_value_heads: 8,
    head_dim: 128,
  };

  const withModel = (result: Rendered, info: unknown = checkpointShape) =>
    setValues(result, {
      "spec.model.registry": "hf",
      "spec.model.name": "org/model",
      "spec.model.info": info,
    });

  it.each(["create", "edit"] as const)(
    "uses the reported model size for a direct deployment on %s",
    (action) => {
      vi.mocked(useRegistryModelVersion).mockReturnValue(
        modelVersionResult({
          name: "v2",
          creation_time: "",
          size: "54 GB",
          info: {
            ...checkpointShape,
            parameter_count: "27B",
            quantization: "fp8",
          },
        }),
      );
      const { result } = renderEndpointForm(action, {
        registries: [{ metadata: { name: "model-nfs" } }],
      });

      setValues(result, {
        "spec.model.registry": "model-nfs",
        "spec.model.name": "qwen3.8-27b-fp8",
        "spec.model.version": "main",
        "spec.model.info": {
          ...checkpointShape,
          parameter_count: "27B",
          quantization: "fp8",
        },
      });

      screen.getByText("endpoints.weights.estimatedFromSize 50.3 GB");
      expect(screen.queryByText(/^endpoints\.weights\.estimated /)).toBeNull();
    },
  );

  it("does not fall back to checkpoint precision for a direct deployment", () => {
    vi.mocked(useRegistryModelVersion).mockReturnValue(
      modelVersionResult({
        name: "v2",
        creation_time: "",
      }),
    );
    const { result } = renderEndpointForm("create", {
      registries: [{ metadata: { name: "hf" } }],
    });

    withModel(result, {
      ...checkpointShape,
      parameter_count: "27B",
      quantization: "fp8",
    });

    expect(
      screen.queryByText(/^endpoints\.weights\.estimated(?:FromSize)? /),
    ).toBeNull();
    screen.getByTestId("kv-cache-estimate");
  });

  it("estimates the KV cache with no catalog in play, offering both fields", () => {
    const { result } = renderEndpointForm("create", {
      registries: [{ metadata: { name: "hf" } }],
    });

    withModel(result, checkpointShape);

    screen.getByTestId("kv-cache-estimate");
    expect(screen.queryByText(/^endpoints\.weights\.declared/)).toBeNull();
    expect(screen.getByTestId("kv-cache-tokens").tagName).toBe("INPUT");
    expect(screen.getByTestId("kv-cache-sequences").tagName).toBe("INPUT");
  });

  it("shows what the catalog declares and checks VRAM against it", () => {
    renderEndpointForm("create", {
      catalogs: [
        catalogA,
        recipeCatalog({
          variant: { vram_minimum_gb: 48 },
          model: { info: { parameter_count: "35B" } },
        }),
      ],
      clusters: [noResourceCluster],
    });
    selectCatalog("recipe-mc");

    screen.getByText("endpoints.weights.declared 48 GB");
    screen.getByTestId("vram-check-badge");
    expect(screen.queryByText("35B")).toBeNull();
  });

  // Flex serves a model baked into its own image: no checkpoint to compute a
  // cache from, even when an existing spec carries model info.
  it("drops the estimate for an engine that needs no model spec", () => {
    const { result } = renderEndpointForm("create", {
      catalogs: [],
      registries: [{ metadata: { name: "hf" } }],
      engines: [engineRef("flex"), engineRef("vllm")],
    });

    setValues(result, { "spec.engine": { engine: "vllm", version: "v1" } });
    withModel(result);
    screen.getByTestId("kv-cache-estimate");

    setValues(result, { "spec.engine": { engine: "flex", version: "v1" } });
    withModel(result);
    expect(screen.queryByTestId("kv-cache-estimate")).toBeNull();
  });

  // A catalog variant states display metadata (parameter count,
  // quantization), not the shape the cache arithmetic needs.
  it.each([
    { case: "the picked checkpoint", stated: {}, picked: true },
    { case: "what the catalog states", stated: checkpointShape, picked: false },
  ])("estimates from $case", ({ stated, picked }) => {
    const { result } = renderEndpointForm("create", {
      catalogs: [
        catalogA,
        recipeCatalog({
          model: {
            info: { parameter_count: "35B", quantization: "fp8", ...stated },
          },
        }),
      ],
      clusters: [noResourceCluster],
      registries: [{ metadata: { name: "hf" } }],
    });
    selectCatalog("recipe-mc");

    if (picked) withModel(result);

    screen.getByTestId("kv-cache-tokens");
    expect(screen.queryByText(/^endpoints\.kvCache\.missingFields/)).toBeNull();
  });

  // A recipe exposing the context window as a feature must not offer it a
  // second time as an estimate field.
  it("reads the context from a recipe feature instead of offering a field", () => {
    renderEndpointForm("create", {
      catalogs: [
        catalogA,
        recipeCatalog({
          model: { info: checkpointShape },
          features: [
            {
              name: "max-model-len",
              display_name: "Context window",
              group: "Core",
              type: "input",
              input: { value_type: "int", default: "8192" },
              engine_args: { max_model_len: "${value}" },
            },
          ],
        }),
      ],
      clusters: [noResourceCluster],
    });
    selectCatalog("recipe-mc");

    const tokens = screen.getByTestId("kv-cache-tokens");
    expect(tokens.tagName).not.toBe("INPUT");
    fireEvent.click(
      screen.getByRole("button", {
        name: "endpoints.wizard.summary.showEstimateDetails",
      }),
    );
    screen.getByRole("button", {
      name: /endpoints\.kvCache\.ownedBy:Context window/,
    });
    expect(tokens.textContent).toBe("8,192");
    expect(screen.getByTestId("kv-cache-sequences").tagName).toBe("INPUT");
  });

  it("requires the declared weights plus the KV cache estimate in VRAM", async () => {
    const { result } = renderEndpointForm("create", {
      catalogs: [
        catalogA,
        recipeCatalog({
          variant: { vram_minimum_gb: 48 },
          model: { info: { ...checkpointShape, parameter_dtype: "bfloat16" } },
        }),
      ],
      clusters: [noResourceCluster],
    });
    selectCatalog("recipe-mc");

    // 2 (K and V) × 32 layers × 8 heads × 128 dims × 2 bytes × 8192 tokens
    // is exactly 1 GiB for one sequence.
    fireEvent.change(screen.getByTestId("kv-cache-tokens"), {
      target: { value: "8192" },
    });
    fireEvent.change(screen.getByTestId("kv-cache-sequences"), {
      target: { value: "1" },
    });

    await waitFor(() =>
      expect(result.current.reviewContext.requiredVramGb).toBe(49),
    );
  });
});

describe("endpoint write payloads", () => {
  const storedEndpoint = () =>
    ({
      ...makeEndpoint({
        metadata: {
          display_name: "Production chat",
          labels: { team: "inference" },
          annotations: { "neutree.ai/catalog-origin": "recipe" },
        },
        spec: {
          cluster: "plain-gpu",
          resources: {
            cpu: "4",
            memory: "8",
            gpu: "1",
            accelerator: { type: "nvidia_gpu", product: T4 },
          } as unknown as Endpoint["spec"]["resources"],
          deployment_options: { scheduler: { type: "consistent_hash" } },
          variables: {
            engine_args: { token: "plain-env-value", optional: null },
          },
          env: { API_TOKEN: "plain-secret-value" },
        },
      }),
      status: { phase: "Running", service_url: "https://example.test/v1" },
    }) as unknown as Endpoint;

  function reopen(record: Endpoint) {
    refineForm.queryData = record;
    const rendered = renderEndpointForm("edit", {
      clusters: [plainGpuCluster()],
    });
    const { select } = (
      refineForm.options as {
        refineCoreProps: {
          queryOptions: {
            select: (response: { data: Endpoint }) => { data: Endpoint };
          };
        };
      }
    ).refineCoreProps.queryOptions;
    act(() =>
      rendered.result.current.form.reset(select({ data: record }).data),
    );
    return rendered;
  }

  it("reopens the API record and preserves the complete untouched edit payload", async () => {
    const stored = storedEndpoint();
    const { result } = reopen(stored);

    expect(await submit(result)).toEqual(stored);
    expect(stored.spec.resources?.cpu).toBe("4");
  });

  it.each([
    { path: "spec.replicas.num", value: "3", sent: 3 },
    { path: "spec.model.version", value: "", sent: "" },
    { path: "spec.model.file", value: "", sent: "" },
    { path: "spec.variables", value: null, sent: null },
    { path: "spec.resources.cpu", value: 2.5, sent: "2.5" },
    { path: "spec.resources.memory", value: 16, sent: "16" },
    {
      path: "spec.resources",
      value: null,
      sent: null,
    },
    { path: "spec.kv_cache", value: null, sent: null },
    { path: "spec.env", value: { API_TOKEN: "" }, sent: { API_TOKEN: "" } },
    { path: "spec.env", value: {}, sent: {} },
    {
      path: "spec.kv_cache",
      value: { provider: "zcache", options: { timeout_seconds: 15 } },
      sent: { provider: "zcache", options: { timeout_seconds: 15 } },
    },
  ])(
    "edits $path without changing sibling payload fields",
    async ({ path, value, sent }) => {
      const stored = storedEndpoint();
      const { result } = reopen(stored);
      setValues(result, { [path]: value });
      const expected = structuredClone(stored);
      const segments = path.split(".");
      let parent = expected as unknown as Record<string, unknown>;
      for (const segment of segments.slice(0, -1)) {
        parent = parent[segment] as Record<string, unknown>;
      }
      parent[segments[segments.length - 1]] = sent;

      expect(await submit(result)).toEqual(expected);
    },
  );

  it.each(["v2", "v1"])(
    "selects an engine and saves version %s with its task",
    async (version) => {
      const stored = storedEndpoint();
      const { result } = reopen(stored);
      mockLists({
        clusters: [plainGpuCluster()],
        engines: [
          {
            ...engineRef("sglang"),
            spec: {
              versions: [{ version: "v1" }, { version: "v2" }],
              supported_tasks: ["embedding"],
            },
          },
        ],
      });
      setValues(result, { "spec.engine.version": "0.31.0" });
      selectOption("spec.engine.engine", "sglang");
      if (version !== "v2") selectOption("spec.engine.version", version);

      expect(await submit(result)).toEqual({
        ...stored,
        spec: {
          ...stored.spec,
          engine: { engine: "sglang", version },
          model: { ...stored.spec.model, task: "embedding" },
        },
      });
    },
  );

  it("blocks a paused CPU-only edit only on the replica minimum", async () => {
    const stored = storedEndpoint();
    stored.spec.cluster = "no-resources";
    stored.spec.replicas = { num: 0 };
    stored.spec.resources = {
      cpu: "4",
      memory: "8",
      gpu: "0",
      accelerator: null,
    } as unknown as Endpoint["spec"]["resources"];
    const { result } = reopen(stored);

    await act(async () => {
      await result.current.form.handleSubmit(
        result.current.form.refineCore.onFinish,
      )();
    });

    expect(refineForm.onFinish).not.toHaveBeenCalled();
    expect(formError(result, "spec.replicas.num")?.message).toBe(
      "endpoints.messages.replicasMustBeAtLeastOne",
    );
    expect(formError(result, "spec.resources.accelerator")).toBeUndefined();
  });

  it("drops API-supplied custom accelerator keys on an untouched edit", async () => {
    const stored = storedEndpoint();
    Object.assign(stored.spec.resources?.accelerator ?? {}, {
      topology: "numa-0",
    });
    const { result } = reopen(stored);
    const expected = storedEndpoint();

    expect(await submit(result)).toEqual(expected);
    expect(stored.spec.resources?.accelerator).toHaveProperty(
      "topology",
      "numa-0",
    );
  });

  it("creates the complete wizard payload from the chosen catalog", async () => {
    const { result } = renderEndpointForm("create", {
      clusters: [plainGpuCluster()],
    });
    selectCatalog("vllm-llama");
    setValues(result, {
      "metadata.name": "new-chat",
      "spec.cluster": "plain-gpu",
      "spec.resources.accelerator": { type: "nvidia_gpu", product: T4 },
    });
    const submitted = await submit(result);

    expect(submitted).toEqual({
      api_version: "v1",
      kind: "Endpoint",
      metadata: {
        name: "new-chat",
        workspace: "default",
        annotations: { "neutree.ai/model-catalog": "vllm-llama" },
      },
      spec: {
        cluster: "plain-gpu",
        model: {
          registry: "hf",
          name: "llama-3",
          version: "1.0",
          file: "model.bin",
          task: "text-generation",
          info: null,
        },
        engine: { engine: "vllm", version: "0.6.0" },
        resources: {
          cpu: "4",
          memory: "8",
          gpu: "1",
          accelerator: { type: "nvidia_gpu", product: T4 },
        },
        replicas: { num: 2 },
        deployment_options: { scheduler: { type: "roundrobin" } },
        variables: { engine_args: { tensor_parallel: "1" } },
        env: {},
      },
    });
  });
});
