import { describe, expect, it } from "vitest";
import {
  amountView,
  currenciesOf,
  roundAmount,
  rowShares,
} from "./cost-amount";

describe("amountView", () => {
  it.each([
    ["0.00000000", "0.00", null],
    ["0.00012300", "<0.01", "0.000123"],
    ["0.00999999", "<0.01", "0.00999999"],
    ["0.01000000", "0.01", null],
    ["0.01499999", "0.01", null],
    ["0.01500000", "0.02", null],
    ["1.00500000", "1.01", null],
    ["1284.35800000", "1,284.36", null],
    ["99999999999999.99500000", "100,000,000,000,000.00", null],
    ["12", "12.00", null],
  ])("%s -> %s", (value, text, exact) => {
    expect(amountView(value)).toEqual({ text, exact });
  });

  it("leaves a value it cannot read as is", () => {
    expect(roundAmount("n/a")).toBe("n/a");
  });
});

it("lists currencies once, sorted, so columns keep their place", () => {
  expect(currenciesOf({ USD: "1", CNY: "2" }, { CNY: "3", EUR: "0" })).toEqual([
    "CNY",
    "EUR",
    "USD",
  ]);
  expect(currenciesOf({})).toEqual([]);
});

it("shares each currency against that currency's total only", () => {
  const total = { CNY: "200", USD: "10" };
  expect(rowShares({ CNY: "50" }, total, ["CNY", "USD"])).toEqual([
    { currency: "CNY", value: 0.25 },
  ]);
  expect(rowShares({ CNY: "50", USD: "5" }, total, ["CNY", "USD"])).toEqual([
    { currency: "CNY", value: 0.25 },
    { currency: "USD", value: 0.5 },
  ]);
  expect(rowShares({ CNY: "0" }, { CNY: "0" }, ["CNY"])).toEqual([]);
});
