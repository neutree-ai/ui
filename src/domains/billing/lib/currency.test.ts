import { describe, expect, it } from "vitest";
import type { IStorage } from "@/foundation/scene/column-visibility-storage";
import { readLastCurrency, rememberCurrency } from "./currency";

const memoryStorage = (): IStorage & { store: Map<string, string> } => {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => void store.set(key, value),
    removeItem: (key) => void store.delete(key),
  };
};

describe("last currency", () => {
  it("is remembered per workspace", () => {
    const storage = memoryStorage();
    rememberCurrency("a", "USD", storage);
    rememberCurrency("b", "EUR", storage);
    expect(readLastCurrency("a", storage)).toBe("USD");
    expect(readLastCurrency("b", storage)).toBe("EUR");
    expect(readLastCurrency("c", storage)).toBeNull();
  });

  it("ignores stored data that is corrupt or not a currency code", () => {
    const storage = memoryStorage();
    storage.setItem("neutree_billing_last_currency", "{not json");
    expect(readLastCurrency("a", storage)).toBeNull();
    storage.setItem("neutree_billing_last_currency", '{"a":"usd"}');
    expect(readLastCurrency("a", storage)).toBeNull();
    storage.setItem("neutree_billing_last_currency", "[1]");
    expect(readLastCurrency("a", storage)).toBeNull();
  });

  it("does not store a value that is not a currency code", () => {
    const storage = memoryStorage();
    rememberCurrency("a", "US", storage);
    expect(storage.store.size).toBe(0);
  });

  it("survives a storage that throws", () => {
    const broken: IStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {},
    };
    expect(readLastCurrency("a", broken)).toBeNull();
    expect(() => rememberCurrency("a", "USD", broken)).not.toThrow();
  });
});
