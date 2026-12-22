import { describe, expect, it } from "vitest";
import {
  apiKeyLabelDetails,
  apiKeyLabelParts,
  apiKeyLabelProps,
  apiKeySearchTexts,
} from "./api-key-label";

describe("apiKeyLabelParts", () => {
  it("keeps the technical name beside a display name", () => {
    expect(
      apiKeyLabelParts({
        name: "apikey-1",
        displayName: "Support",
        description: "Production calls",
      }),
    ).toEqual({
      primary: "Support",
      technicalName: "apikey-1",
      description: "Production calls",
    });
  });

  it("falls back to the technical name without repeating it", () => {
    expect(apiKeyLabelParts({ name: "apikey-1", displayName: "  " })).toEqual({
      primary: "apikey-1",
      technicalName: null,
      description: null,
    });
    expect(
      apiKeyLabelParts({ name: "same", displayName: "same" }).technicalName,
    ).toBeNull();
  });

  it("drops a blank description and tolerates an unresolved key", () => {
    expect(apiKeyLabelParts({ description: "  " })).toEqual({
      primary: "",
      technicalName: null,
      description: null,
    });
  });
});

describe("apiKeyLabelDetails", () => {
  it("lists only the lines that exist", () => {
    expect(
      apiKeyLabelDetails(
        { primary: "Support", technicalName: "apikey-1", description: null },
        "Name",
      ),
    ).toEqual(["Support", "Name: apikey-1"]);
    expect(
      apiKeyLabelDetails(
        { primary: "apikey-1", technicalName: null, description: "d" },
        "Name",
      ),
    ).toEqual(["apikey-1", "d"]);
  });
});

it("labels a key without a name by its id", () => {
  expect(apiKeyLabelProps({ id: "key-1" }).name).toBe("key-1");
});

describe("apiKeySearchTexts", () => {
  it("covers both names, the description and the id", () => {
    expect(
      apiKeySearchTexts({
        id: "key-1",
        metadata: { name: "analytics", display_name: "Analytics Prod" },
        spec: { description: "Nightly ETL" },
      }),
    ).toEqual(["Analytics Prod", "analytics", "Nightly ETL", "key-1"]);
  });

  it("leaves out what the key does not have", () => {
    expect(
      apiKeySearchTexts({ id: "key-1", metadata: null, spec: null }),
    ).toEqual(["key-1"]);
  });
});
