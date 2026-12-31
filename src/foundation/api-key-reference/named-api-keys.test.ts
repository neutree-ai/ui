import { expect, it } from "vitest";
import { mergeNamedApiKeys, offeredApiKeys } from "./named-api-keys";

const own = {
  id: "own",
  metadata: { name: "own", display_name: "Zebra" },
  spec: { description: "mine" },
};
const row = (id: string, display_name: string | null = null) => ({
  id,
  workspace: "default",
  name: id,
  display_name,
});

it("keeps the full record of a key the caller can open, sorted by label", () => {
  const keys = mergeNamedApiKeys([own], [row("own", "Zebra"), row("bot")]);
  expect(keys).toEqual([
    {
      id: "bot",
      metadata: { name: "bot", display_name: undefined },
      readable: false,
    },
    { ...own, readable: true },
  ]);
});

const truncated = {
  api_key_ids: ["a", "unnamed"],
  api_key_ids_truncated: true,
};
const complete = { ...truncated, api_key_ids_truncated: false };

it.each([
  ["complete", complete, "", ["a"], []],
  ["complete, one selected", complete, "b", ["a", "b"], []],
  ["truncated", truncated, "", ["a"], ["b", "c"]],
  ["unknown", undefined, "b", ["b"], ["a", "c"]],
])(
  "offers the keys when the found ones are %s",
  (_, found, selected, listed, searchOnly) => {
    const offered = offeredApiKeys(
      ["a", "b", "c"].map((id) => ({ id })),
      found,
      selected,
    );
    const ids = (hidden: boolean) =>
      offered.filter((key) => key.searchOnly === hidden).map(({ id }) => id);
    expect(ids(false)).toEqual(listed);
    expect(ids(true)).toEqual(searchOnly);
  },
);
