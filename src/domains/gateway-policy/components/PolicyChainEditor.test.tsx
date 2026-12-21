import { type DataProvider, Refine } from "@refinedev/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { emptyChain } from "@/domains/gateway-policy/lib/chain";
import { PolicyChainEditor } from "./PolicyChainEditor";

it("opens the shared guardrail from either output after applying Both", () => {
  render(
    <Refine
      dataProvider={{
        default: { getApiUrl: () => "" } as unknown as DataProvider,
      }}
      options={{ disableTelemetry: true }}
    >
      <PolicyChainEditor
        title="Global"
        editable
        scope={{ scope_type: "global" }}
        chain={emptyChain()}
      />
    </Refine>,
  );
  const click = (key: string) =>
    fireEvent.click(screen.getByText(`gateway_policies.${key}`));
  click("edit");
  click("add");
  click("types.content_guardrail");
  fireEvent.change(screen.getByLabelText("gateway_policies.fields.id"), {
    target: { value: "safe" },
  });
  click("options.both");
  click("fields.keywords");
  fireEvent.change(screen.getByLabelText("gateway_policies.fields.keyword"), {
    target: { value: "secret" },
  });
  screen.getByText("gateway_policies.streamingDeny");
  fireEvent.click(screen.getByText("buttons.apply"));
  const links = screen.getAllByText(/^gateway_policies\.linked:/);
  expect(links).toHaveLength(2);
  screen.getByText("gateway_policies.remove");
  fireEvent.click(links[1]);
  screen.getByDisplayValue("secret");
});
