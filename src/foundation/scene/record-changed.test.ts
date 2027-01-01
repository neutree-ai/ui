import { describe, expect, it } from "vitest";
import { recordChanged } from "./record-changed";

const opened = {
  id: 1,
  metadata: { name: "a", labels: { x: "1" }, update_timestamp: "10:00" },
  spec: { replicas: 1, env: { A: "1", B: "2" } },
  status: { phase: "Pending" },
};

describe("recordChanged", () => {
  it.each([
    ["status", { ...opened, status: { phase: "Running" } }, false],
    [
      "update time",
      {
        ...opened,
        metadata: { ...opened.metadata, update_timestamp: "10:05" },
      },
      false,
    ],
    [
      "key order",
      { ...opened, spec: { env: { B: "2", A: "1" }, replicas: 1 } },
      false,
    ],
    ["spec", { ...opened, spec: { ...opened.spec, replicas: 2 } }, true],
    [
      "labels",
      { ...opened, metadata: { ...opened.metadata, labels: {} } },
      true,
    ],
  ])("a different %s", (_part, latest, changed) => {
    expect(recordChanged(opened, latest)).toBe(changed);
  });
});
