import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("@/foundation/api-key-reference/ApiKeyLink", () => ({
  ApiKeyLink: ({ id }: { id: string }) => `name of ${id}`,
}));
vi.mock("./DatasetEndpoint", () => ({ DatasetEndpoint: () => "chat" }));

import { makeBuiltinDataset, makeDataset } from "../testing/builders";
import { DatasetSource } from "./DatasetSource";

const access_log = {
  api_key_id: "k1",
  endpoint: "chat",
  model: "qwen",
} as never;

it.each([
  ["built-in", makeBuiltinDataset(), "datasets.source.builtin"],
  [
    "access-log",
    makeDataset({ spec: { source_type: "access-log", access_log } }),
    "datasets.source.accessLog · ai_traces.filters.apiKey name of k1 · ai_traces.endpointTypes.endpoint chat · ai_traces.filters.model qwen",
  ],
])("names the source of a %s dataset", (_, dataset, text) => {
  const { container } = render(<DatasetSource dataset={dataset} />);
  expect(container.textContent?.trim()).toBe(text);
});
