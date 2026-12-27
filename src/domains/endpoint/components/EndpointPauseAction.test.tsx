import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeEndpoint } from "@/domains/endpoint/testing/builders";
import type { Endpoint } from "@/domains/endpoint/types";
import {
  EndpointPauseAction,
  EndpointPauseProvider,
} from "./EndpointPauseAction";

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  invalidate: vi.fn(),
}));

vi.mock("@refinedev/core", () => ({
  useUpdate: () => ({ mutateAsync: mocks.update, isLoading: false }),
  useInvalidate: () => mocks.invalidate,
}));

vi.mock("@/foundation/scene/Table", () => ({
  RowAction: ({ onClick, title }: { onClick: () => void; title: string }) => (
    <button type="button" onClick={onClick}>
      {title}
    </button>
  ),
}));

// The action lives inside a dropdown that closes on the click opening the
// confirmation; the harness drops the action the same way.
function MenuHarness({ endpoint }: { endpoint: Endpoint }) {
  const [menuOpen, setMenuOpen] = useState(true);

  return (
    <EndpointPauseProvider>
      {menuOpen && (
        <div>
          <EndpointPauseAction endpoint={endpoint} />
          <button type="button" onClick={() => setMenuOpen(false)}>
            close menu
          </button>
        </div>
      )}
    </EndpointPauseProvider>
  );
}

const cases = [
  {
    action: "pause",
    count: 3,
    next: 0,
    labels: { team: "inference" },
    nextLabels: { team: "inference", "neutree.ai/last_replicas": "3" },
    title: "endpoints.pauseConfirm.pauseTitle",
    description: "endpoints.pauseConfirm.pauseDescription:chat",
  },
  {
    action: "resume",
    count: 0,
    next: 3,
    labels: { team: "inference", "neutree.ai/last_replicas": "3" },
    nextLabels: { team: "inference" },
    title: "endpoints.pauseConfirm.resumeTitle",
    description: "endpoints.pauseConfirm.resumeDescription:chat,3",
  },
];

const endpointFor = ({ count, labels }: (typeof cases)[number]) =>
  makeEndpoint({
    metadata: {
      labels: labels as Record<string, string>,
      annotations: { owner: "operator" },
    },
    spec: {
      replicas: { num: count },
      placement: {
        node_selector: { pool: "inference" },
        device_selector: [{ node: "gpu-a", ids: ["GPU-a"] }],
      },
    },
  });

const openConfirm = (action: string) => {
  fireEvent.click(
    screen.getByRole("button", { name: `endpoints.actions.${action}` }),
  );
  fireEvent.click(screen.getByText("close menu"));
  return screen.getByRole("alertdialog");
};

describe("EndpointPauseAction", () => {
  beforeEach(() => {
    mocks.update.mockReset().mockResolvedValue({});
    mocks.invalidate.mockReset().mockResolvedValue(undefined);
  });

  it.each(cases)(
    "$action asks for confirmation, then sends the complete record with only replicas and labels changed",
    async (row) => {
      const endpoint = endpointFor(row);
      render(<MenuHarness endpoint={endpoint} />);

      const dialog = openConfirm(row.action);
      expect(dialog.textContent).toContain(row.title);
      expect(dialog.textContent).toContain(row.description);
      expect(mocks.update).not.toHaveBeenCalled();

      fireEvent.click(
        screen.getByRole("button", { name: `endpoints.actions.${row.action}` }),
      );

      await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
      expect(mocks.update).toHaveBeenCalledWith({
        resource: "endpoints",
        id: "chat",
        values: {
          ...endpoint,
          metadata: { ...endpoint.metadata, labels: row.nextLabels },
          spec: { ...endpoint.spec, replicas: { num: row.next } },
        },
        mutationMode: "pessimistic",
        meta: {
          idColumnName: "metadata->name",
          workspace: "default",
          workspaced: true,
        },
        successNotification: false,
        errorNotification: false,
      });
      expect(endpoint.spec.replicas?.num).toBe(row.count);
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    },
  );

  it("sends nothing when the confirmation is cancelled", async () => {
    render(<MenuHarness endpoint={endpointFor(cases[0])} />);

    openConfirm("pause");
    fireEvent.click(screen.getByRole("button", { name: "buttons.cancel" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
