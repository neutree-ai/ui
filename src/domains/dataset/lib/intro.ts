import type { TFunction } from "i18next";
import type { Dataset } from "../types";
import { isBuiltinDataset } from "./dataset";

/** One sentence per built-in dataset; a name's contents never change. */
const BUILTIN_INTROS: Record<string, string> = {
  "fixed-1k-128": "datasets.intro.fixed1k128",
  "fixed-1k-1k": "datasets.intro.fixed1k1k",
  "fixed-8k-1k": "datasets.intro.fixed8k1k",
  sharegpt: "datasets.intro.sharegpt",
  "agent-toolcall": "datasets.intro.agentToolcall",
};

/** What a built-in dataset contains; null for any other dataset. */
export const datasetIntro = (dataset: Dataset, t: TFunction): string | null => {
  const key = isBuiltinDataset(dataset)
    ? BUILTIN_INTROS[dataset.metadata.name]
    : undefined;
  return key ? t(key) : null;
};
