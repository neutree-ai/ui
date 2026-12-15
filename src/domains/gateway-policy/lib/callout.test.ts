import { expect, it } from "vitest";
import { calloutErrors } from "./callout";
import { saveRequest, selectedScope } from "./policies";

const item = { id: "guard", url: "https://guard.example/check" };

it.each([
  "http://0.0.0.0",
  "http://[::]:88",
  "https://user@host",
  "https://host/?token=x",
  "http://host#fragment",
  "http:///path",
  "file:///path",
])("rejects invalid service URL %s", (url) => {
  expect(calloutErrors("request", { ...item, url }, []).url).toBeDefined();
});

it("checks stage-local uniqueness and the byte length of IDs", () => {
  expect(calloutErrors("request", item, ["guard"]).id).toBe("duplicate");
  expect(
    calloutErrors("request", { ...item, id: "验".repeat(22) }, []).id,
  ).toBeDefined();
});

it("accepts stream minima and rejects values inside the gap above zero", () => {
  expect(
    calloutErrors(
      "response_stream",
      {
        ...item,
        window_bytes: 4,
        window_max_wait_ms: 10,
        timeout_ms: 5000,
        allow_mutations: ["text"],
      },
      [],
    ),
  ).toEqual({});
  expect(
    calloutErrors(
      "response_stream",
      {
        ...item,
        window_bytes: 3,
        window_max_wait_ms: 9,
        timeout_ms: 5001,
        input: "metadata",
      },
      [],
    ),
  ).toMatchObject({
    window_bytes: "window",
    window_max_wait_ms: "wait",
    timeout_ms: "range",
    input: "input",
  });
});

it("deletes only the selected route after the last callout is removed", () => {
  const { scope } = selectedScope(
    "prod",
    new URLSearchParams("kind=external-endpoint&name=chat"),
  );
  if (!scope) throw new Error("route missing");
  const request = saveRequest(scope, { request: [] });
  expect(request.method).toBe("delete");
  expect(
    Object.fromEntries(
      new URL(request.url, "https://example.org").searchParams,
    ),
  ).toEqual({
    scope_type: "route",
    workspace: "prod",
    target_kind: "external-endpoint",
    target_name: "chat",
  });
  expect(saveRequest(scope, { request: [], response: [item] }).method).toBe(
    "put",
  );
});
