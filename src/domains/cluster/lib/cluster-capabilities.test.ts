import { describe, expect, it } from "vitest";
import {
  getCapabilityAvailability,
  isCapabilityEnabled,
} from "@/foundation/accelerator/capability-availability";
import { bareKubernetesCluster } from "../testing/visual-fixtures";

const cluster = {
  ...bareKubernetesCluster,
  spec: { ...bareKubernetesCluster.spec, version: "v1.4.0" },
  status: { version: "v1.4.0", image: null, dashboard_url: null },
};

const requirements = {
  cluster_types: ["kubernetes"],
  min_cluster_version: "1.3.1-0",
};

describe("accelerator capabilities", () => {
  it.each([
    ["v1.3.0+build.2", "upgrade"],
    ["v1.3.1-0", "enabled"],
    ["v1.3.1-rc.1", "enabled"],
    ["", "unknown"],
  ])(
    "checks the running version %s, not the requested upgrade",
    (version, expected) => {
      const running = { ...cluster, status: { ...cluster.status, version } };
      expect(getCapabilityAvailability(running, requirements)).toBe(expected);
    },
  );

  it("distinguishes plugin support from explicit opt-in", () => {
    expect(isCapabilityEnabled(cluster, "device_cordon")).toBe(true);
    expect(getCapabilityAvailability(cluster)).toBe("hidden");
    expect(
      getCapabilityAvailability(cluster, {
        ...requirements,
        cluster_types: ["ssh"],
      }),
    ).toBe("hidden");
    expect(
      getCapabilityAvailability(cluster, {
        ...requirements,
        requires: ["accelerator_virtualization"],
      }),
    ).toBe("disabled");
    expect(
      getCapabilityAvailability(cluster, {
        ...requirements,
        min_cluster_version: "1.4.1",
      }),
    ).toBe("upgrade");
  });
});
