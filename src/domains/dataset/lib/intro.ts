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

/** What the dataset is and where its text comes from, for the overview. */
export const datasetIntro = (dataset: Dataset, t: TFunction): string =>
  isBuiltinDataset(dataset)
    ? t(BUILTIN_INTROS[dataset.metadata.name] ?? "datasets.intro.builtin")
    : t("datasets.intro.accessLog", {
        endpoint: dataset.spec.access_log?.endpoint,
      });
