import { useTranslation } from "@/foundation/lib/i18n";
import { type BenchmarkFormat, benchmarkFormat } from "../lib/format";

/** The figures of a benchmark as text in the current language. */
export const useBenchmarkFormat = (): BenchmarkFormat => {
  const { t, i18n } = useTranslation();
  return benchmarkFormat(t, i18n.resolvedLanguage);
};
