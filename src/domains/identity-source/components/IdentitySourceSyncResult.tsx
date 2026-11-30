import {
  lastSyncView,
  type SyncResult,
} from "@/domains/identity-source/lib/identity-source-display-sync";
import type { IdentitySource } from "@/domains/identity-source/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { STATUS_TONE } from "@/foundation/role/status-tone";
import Timestamp from "@/foundation/role/Timestamp";
import { EmptyValue } from "@/foundation/type/EmptyValue";

const pillClassNames: Record<SyncResult, string> = {
  ok: STATUS_TONE.positive,
  failed: STATUS_TONE.serious,
  pending: STATUS_TONE.notice,
};

export function SyncResultPill({ result }: { result: SyncResult }) {
  const { t } = useTranslation();
  return (
    <span
      data-testid="identity-source-sync-result"
      className={cn(
        "inline-flex whitespace-nowrap rounded-lg px-2 py-0.5 text-xs font-semibold",
        pillClassNames[result],
      )}
    >
      {t(`identity_sources.syncResults.${result}`)}
    </span>
  );
}

export function IdentitySourceLastSync({ record }: { record: IdentitySource }) {
  const view = lastSyncView(record);
  if (!view) {
    return (
      <span data-testid="identity-source-sync-result">
        <EmptyValue />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <SyncResultPill result={view.result} />
      {view.finishedAt && <Timestamp timestamp={view.finishedAt} relative />}
    </span>
  );
}
