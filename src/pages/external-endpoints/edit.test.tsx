import { fireEvent, render, screen } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { useExternalEndpointForm } from "@/domains/external-endpoint/hooks/use-external-endpoint-form";
import { makeExternalEndpoint } from "@/domains/external-endpoint/testing/fixtures";
import { ExternalEndpointsEdit } from "./edit";

vi.mock("@/domains/external-endpoint/hooks/use-external-endpoint-form", () => ({
  useExternalEndpointForm: vi.fn(),
}));
vi.mock("@/foundation/scene/ResourceForm", () => ({
  ResourceForm: ({ children }: PropsWithChildren) => <form>{children}</form>,
}));

function renderPage(query: object) {
  const refetch = vi.fn();
  vi.mocked(useExternalEndpointForm).mockReturnValue({
    form: { refineCore: { query: { refetch, ...query } } },
    specFields: <input aria-label="timeout" />,
  } as unknown as ReturnType<typeof useExternalEndpointForm>);
  render(<ExternalEndpointsEdit />, { wrapper: MemoryRouter });
  return refetch;
}

it("shows not found instead of the form when the endpoint does not exist", () => {
  renderPage({});

  screen.getByText("pages.error.notFound");
  expect(screen.queryByLabelText("timeout")).toBeNull();
});

it("replaces the form with a retry when the read fails", () => {
  const refetch = renderPage({ isError: true });

  screen.getByText("external_endpoints.messages.loadFailed");
  expect(screen.queryByLabelText("timeout")).toBeNull();

  fireEvent.click(
    screen.getByRole("button", { name: "external_endpoints.actions.retry" }),
  );
  expect(refetch).toHaveBeenCalledOnce();
});

it("keeps the loaded form when a refetch fails", () => {
  renderPage({ isError: true, data: { data: makeExternalEndpoint() } });

  screen.getByLabelText("timeout");
});
