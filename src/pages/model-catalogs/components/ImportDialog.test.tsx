import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ImportDialog } from "./ImportDialog";

const createResource = vi.fn().mockResolvedValue({ data: {} });

vi.mock("@refinedev/core", () => ({
  useCreate: () => ({ mutateAsync: createResource }),
  useUpdate: () => ({ mutateAsync: vi.fn() }),
  useDataProvider: () => () => ({ getOne: async () => ({ data: null }) }),
}));
vi.mock("@/foundation/hooks/use-workspace", () => ({
  ALL_WORKSPACES: "_all_",
  useWorkspace: () => ({ current: "default" }),
}));

it("lists an invalid document at its position and imports the others", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImportDialog open onOpenChange={() => {}} />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByPlaceholderText(/kind: ModelCatalog/), {
    target: {
      value: `apiVersion: v1
metadata:
  name: no-kind
---
# only a comment
---
apiVersion: v1
kind: ModelCatalog
metadata:
  name: my-catalog`,
    },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "model_catalogs.import.submit" }),
  );

  const invalid = within(await screen.findByRole("row", { name: /no-kind/ }));
  invalid.getByRole("cell", { name: "1" });
  invalid.getByText("components.yamlImport.errors.invalidFields:kind");
  const created = within(screen.getByRole("row", { name: /my-catalog/ }));
  created.getByRole("cell", { name: "3" });
  created.getByText("model_catalogs.import.created");
  expect(createResource).toHaveBeenCalledOnce();
});
