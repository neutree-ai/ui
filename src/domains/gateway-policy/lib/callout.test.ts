import { expect, it } from "vitest";
import {
  calloutErrors,
  calloutView,
  parseParams,
  stageCallout,
} from "./callout";
import { emptyChain } from "./chain";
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

it.each(["-name", "word space", "é", "x".repeat(65)])(
  "rejects invalid ID %s",
  (id) => {
    expect(calloutErrors("request", { ...item, id }, []).id).toBe("id");
  },
);

it("checks custom names against every policy in the stage", () => {
  expect(calloutErrors("request", item, [item.id]).id).toBe("duplicate");
});

it.each(["null", "[]", "true", "3", '"string"', "{"])(
  "rejects non-object or invalid parameters %s",
  (text) => {
    expect(parseParams(text).error).toBe("params");
  },
);
it("counts serialized UTF-8 bytes, preserving empty objects and omitting blank input", () => {
  const value = { x: "é".repeat(8188) };
  expect(parseParams(JSON.stringify(value, null, 2)).value).toEqual(value);
  expect(parseParams(JSON.stringify({ x: `${value.x}a` })).error).toBe(
    "paramsSize",
  );
  expect(parseParams("{}").value).toEqual({});
  expect(parseParams(" ").value).toBeUndefined();
});

const atLimit = `${"é".repeat(4095)}\t~`;
it.each(["", atLimit])(
  "accepts optional credentials up to 8192 bytes (#%#)",
  (credential) => {
    expect(
      calloutErrors(
        "request",
        { ...item, credential, credential_header: "X-Auth_2" },
        [],
      ),
    ).toEqual({});
  },
);

it.each([`${atLimit}x`, " \t ", "a\r", "a\n", "a\0", "a\x1f", "a\x7f"])(
  "rejects invalid credential #%#",
  (credential) => {
    expect(
      calloutErrors("request", { ...item, credential }, []).credential,
    ).toBeDefined();
  },
);

it.each(["Bad Name", "X:Token", "X-é"])(
  "rejects invalid header name %s",
  (credential_header) => {
    expect(
      calloutErrors("request", { ...item, credential_header }, [])
        .credential_header,
    ).toBeDefined();
  },
);

it("sends only the requested credential operation per callout in a PUT", () => {
  const stored = { ...item, has_credential: true };
  const { values } = saveRequest(
    { scope_type: "global" },
    {
      ...emptyChain(),
      request: [
        { ...stored, credential: "", clear_credential: false },
        { ...stored, id: "replace", credential: "new", clear_credential: true },
      ],
      response: [{ ...stored, clear_credential: true }],
    },
  );
  expect(values?.chain).toStrictEqual({
    ...emptyChain(),
    request: [
      { ...item, fail_mode: "close" },
      { ...item, fail_mode: "close", id: "replace", credential: "new" },
    ],
    response: [{ ...item, fail_mode: "close", clear_credential: true }],
  });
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
  const request = saveRequest(scope, emptyChain());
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
  expect(saveRequest(scope, { ...emptyChain(), response: [item] }).method).toBe(
    "put",
  );
});

it("validates just the active fields and restores hidden stream settings on return", () => {
  const draft = {
    ...item,
    inspect_blocks: ["thinking"],
    window_bytes: 2,
    input: "conversation" as const,
  };
  const ingress = stageCallout("ingress", draft);
  expect(ingress).toEqual(item);
  expect(calloutErrors("ingress", ingress, [])).toEqual({});
  expect(stageCallout("response", draft)).toEqual({
    ...item,
    input: "conversation",
    inspect_blocks: ["thinking"],
  });
  expect(
    calloutErrors("response_stream", stageCallout("response_stream", draft), [])
      .window_bytes,
  ).toBe("window");
});

it.each([
  ["ingress", "unsupportedMutation"],
  ["request", "mutation"],
] as const)("keeps conflicting changes removable in %s", (stage, reason) => {
  const draft = { ...item, allow_mutations: ["messages"] };
  expect(calloutView(stage, draft).choices).toContainEqual({
    name: "messages",
    checked: true,
    restricted: reason,
  });
  expect(calloutErrors(stage, draft, []).allow_mutations).toBe(reason);
});
