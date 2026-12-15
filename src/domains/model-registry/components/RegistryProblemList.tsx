import { AlertTriangle, XCircle } from "lucide-react";
import {
  registryProblemPath,
  registryProblemText,
} from "@/domains/model-registry/lib/registry-problems";
import { useTranslation } from "@/foundation/lib/i18n";
import type { RegistryProblem } from "@/foundation/model-reference/registry-models";

/** Structure-check problems, named in the user's language where the code is
 * known; the server's English message stays available on hover. */
export const RegistryProblemList = ({
  problems,
  tone,
}: {
  problems: RegistryProblem[];
  tone: "error" | "warning";
}) => {
  const { t } = useTranslation();
  const Icon = tone === "error" ? XCircle : AlertTriangle;

  if (!problems.length) return null;

  return (
    <ul className="space-y-1">
      {problems.map((problem) => {
        const path = registryProblemPath(problem);

        return (
          <li
            key={`${problem.code}-${problem.path ?? ""}`}
            className={
              tone === "error"
                ? "flex gap-1.5 text-xs text-destructive"
                : "flex gap-1.5 text-xs text-amber-600 dark:text-amber-500"
            }
            title={problem.message}
            data-testid={`registry-problem-${problem.code}`}
          >
            <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 break-words">
              {registryProblemText(problem, t)}
              {path ? (
                <span className="ml-1 font-mono text-muted-foreground">
                  {path}
                </span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
};
