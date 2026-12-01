import { describe, expect, it } from "vitest";
import type {
  AcceleratorSample,
  GpuAllocation,
} from "@/foundation/accelerator/accelerator-observations";
import { makeAcceleratorSample } from "@/foundation/testing/resource-builders";
import {
  cardReplicaUtilization,
  replicaGroupUsage,
  utilizationAcrossGpus,
} from "./replica-usage";

const allocation = (uuid: string, replica = "ep-0"): GpuAllocation => ({
  endpoint: "ep",
  workspace: "default",
  model: "m",
  node: "node-a",
  uuid,
  replica,
  instance: "ep",
  memoryMiB: 8192,
});

const samplesFor = (
  uuid: string,
  memoryGiB: number | null,
  utilization: number | null,
  replica = "ep-0",
): AcceleratorSample[] => {
  const labels = {
    node: "node-a",
    accelerator_uuid: uuid,
    endpoint: "ep",
    instance_id: "ep",
    replica,
  };
  return [
    ...(memoryGiB == null
      ? []
      : [
          makeAcceleratorSample(
            "neutree_endpoint_replica_accelerator_memory_used_bytes",
            memoryGiB * 1024 ** 3,
            labels,
          ),
        ]),
    ...(utilization == null
      ? []
      : [
          makeAcceleratorSample(
            "neutree_endpoint_replica_accelerator_utilization_ratio",
            utilization,
            labels,
          ),
        ]),
  ];
};

describe("replicaGroupUsage", () => {
  it.each([
    {
      name: "every device measured",
      readings: [
        [10, 0.5],
        [6, 0.25],
      ],
      expected: {
        actualMiB: 16384,
        averageUtilization: 37.5,
        peakUtilization: 50,
      },
    },
    {
      name: "one device missing memory",
      readings: [
        [10, 0.5],
        [null, 0.25],
      ],
      expected: {
        actualMiB: null,
        averageUtilization: 37.5,
        peakUtilization: 50,
      },
    },
    {
      name: "one device missing utilization",
      readings: [
        [10, 0.5],
        [6, null],
      ],
      expected: {
        actualMiB: 16384,
        averageUtilization: null,
        peakUtilization: null,
      },
    },
    {
      name: "no devices",
      readings: [],
      expected: {
        actualMiB: null,
        averageUtilization: null,
        peakUtilization: null,
      },
    },
  ])("$name", ({ readings, expected }) => {
    const uuids = readings.map((_, index) => `GPU-${index}`);
    expect(
      replicaGroupUsage(
        uuids.map((uuid) => allocation(uuid)),
        readings.flatMap(([memory, util], index) =>
          samplesFor(uuids[index], memory, util),
        ),
      ),
    ).toEqual(expected);
  });
});

describe("cardReplicaUtilization", () => {
  it.each([
    {
      name: "one replica keeps its own reading",
      readings: [0.75],
      expected: { value: 75, shared: false, replicas: [75] },
    },
    {
      name: "shared card shows the busiest replica",
      readings: [0.5, 0.75, 0.25, 0.1],
      expected: { value: 75, shared: true, replicas: [50, 75, 25, 10] },
    },
    {
      name: "an unsampled replica leaves no card figure",
      readings: [0.5, null],
      expected: { value: null, shared: true, replicas: [50, null] },
    },
  ])("$name", ({ readings, expected }) => {
    const replicas = readings.map((_, index) => `ep-${index}`);
    expect(
      cardReplicaUtilization(
        replicas.map((replica) => allocation("GPU-0", replica)),
        readings.flatMap((util, index) =>
          samplesFor("GPU-0", null, util, replicas[index]),
        ),
      ),
    ).toEqual(expected);
  });
});

describe("utilizationAcrossGpus", () => {
  it.each([
    { cards: [50, 75], expected: { average: 62.5, peak: 75 } },
    { cards: [50, null], expected: null },
    { cards: [], expected: null },
  ])("$cards -> $expected", ({ cards, expected }) => {
    expect(utilizationAcrossGpus(cards)).toEqual(expected);
  });
});
