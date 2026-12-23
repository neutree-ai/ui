import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeBuiltinDataset,
  makeDataset,
} from "@/domains/dataset/testing/builders";
import type { Dataset } from "@/domains/dataset/types";

const useShow = vi.hoisted(() => vi.fn());
vi.mock("@refinedev/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@refinedev/core")>()),
  useShow,
}));
vi.mock("@/domains/dataset/components/DatasetActions", () => ({
  DatasetCancelProvider: ({ children }: { children: React.ReactNode }) =>
    children,
  DatasetCancelAction: () => null,
  useDatasetDeleteConfirmation: () => ({}),
}));
vi.mock("@/domains/dataset/components/DatasetOverview", () => ({
  DatasetOverview: () => "overview",
}));
vi.mock("@/domains/dataset/components/DatasetRequests", () => ({
  DatasetRequests: () => "requests",
}));
vi.mock("@/domains/dataset/components/DatasetSource", () => ({
  DatasetSource: () => null,
}));
vi.mock("@/foundation/scene/CreateButton", () => ({
  CreateButton: ({ children }: { children: React.ReactNode }) => (
    <button type="button">{children}</button>
  ),
}));
vi.mock("@/foundation/scene/ShowPage", () => {
  const ShowPage = ({
    children,
    canEdit,
    canDelete,
  }: {
    children: React.ReactNode;
    canEdit: boolean;
    canDelete: boolean;
  }) => (
    <div data-testid="page" data-edit={canEdit} data-delete={canDelete}>
      {children}
    </div>
  );
  ShowPage.ObjectHeader = ({ title }: { title: string }) => <h1>{title}</h1>;
  ShowPage.Row = () => null;
  ShowPage.Meta = () => null;
  return { ShowPage };
});

import { DatasetsShow } from "./show";

const show = (dataset: Dataset, url = "/") => {
  useShow.mockReturnValue({ query: { data: { data: dataset } } });
  render(
    <MemoryRouter initialEntries={[url]}>
      <DatasetsShow />
    </MemoryRouter>,
  );
};

beforeEach(() => {
  useShow.mockReset();
});

describe("DatasetsShow", () => {
  it("opens a ready dataset on its overview, or on the tab in the URL", () => {
    show(makeDataset());
    // The requests are mounted too, so that they are already read, but hidden.
    expect(screen.getByRole("tabpanel").textContent).toBe("overview");
    screen.getByText("requests");
    cleanup();
    show(makeDataset(), "/?tab=requests");
    expect(screen.getByRole("tabpanel").textContent).toBe("requests");
  });

  it("explains a failure and offers a new dataset", () => {
    show(
      makeDataset({
        status: {
          phase: "Failed",
          reason: "NoMatchingRequests",
          error_message: "0 records",
        },
      }),
    );
    screen.getByText("datasets.failure.noMatchingRequests");
    screen.getByText("0 records");
    screen.getByRole("button", { name: "datasets.create" });
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("shows progress and the problem being retried", () => {
    show(
      makeDataset({ status: { phase: "Building", error_message: "queued" } }),
    );
    screen.getByText("datasets.building.title");
    screen.getByText("queued");
  });

  it("says so while a cancel is being applied", () => {
    show(
      makeDataset({ spec: { cancel: true }, status: { phase: "Building" } }),
    );
    screen.getByText("datasets.cancelling.title");
  });

  it("polls until the phase is final", () => {
    show(makeDataset());
    const [{ queryOptions }] = useShow.mock.calls[0];
    const { refetchInterval } = queryOptions;
    expect(refetchInterval({ data: makeDataset({ status: null }) })).toBe(3000);
    expect(refetchInterval({ data: makeDataset() })).toBe(false);
  });

  it.each([
    { name: "built-in", dataset: makeBuiltinDataset(), can: "false" },
    { name: "extracted", dataset: makeDataset(), can: "true" },
  ])("delete on a $name dataset -> $can", ({ dataset, can }) => {
    show(dataset);
    expect(screen.getByTestId("page").dataset).toMatchObject({
      edit: "false",
      delete: can,
    });
  });
});
