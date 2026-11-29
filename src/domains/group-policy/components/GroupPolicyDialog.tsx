import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LoadingIcon } from "@/components/ui/loading";
import { ModelEntryList } from "@/domains/group-policy/components/ModelEntryList";
import { ModelEntryPicker } from "@/domains/group-policy/components/ModelEntryPicker";
import { TokenQuotaFields } from "@/domains/group-policy/components/TokenQuotaFields";
import { useTokenQuotaInput } from "@/domains/group-policy/hooks/use-token-quota-input";
import {
  addEntries,
  groupPolicyRules,
  removeEntry,
} from "@/domains/group-policy/lib/model-entries";
import type {
  GroupPolicy,
  GroupPolicyModel,
  GroupTokenQuota,
} from "@/domains/group-policy/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { LabelWithHint } from "@/foundation/scene/InfoHint";

/** Edits the lists and the token pool of a group's policy. Mount it when opening. */
export function GroupPolicyDialog({
  policy,
  groupLabel,
  saving,
  error,
  onOpenChange,
  onSave,
}: {
  policy?: GroupPolicy;
  groupLabel: string;
  saving?: boolean;
  error?: string;
  onOpenChange: (open: boolean) => void;
  onSave: (
    allowed: GroupPolicyModel[],
    denied: GroupPolicyModel[],
    tokenQuota: GroupTokenQuota | null,
  ) => void;
}) {
  const { t } = useTranslation();
  const initial = groupPolicyRules(policy);
  const [allowed, setAllowed] = useState(initial.allowed);
  const [denied, setDenied] = useState(initial.denied);
  const quota = useTokenQuotaInput(initial.tokenQuota);

  const list = (
    id: "allowed" | "denied",
    entries: GroupPolicyModel[],
    setEntries: (next: GroupPolicyModel[]) => void,
  ) => (
    <div className="space-y-2">
      <LabelWithHint
        hint={
          id === "allowed"
            ? t("group_policies.hints.allowed")
            : t("group_policies.hints.denied")
        }
      >
        {id === "allowed"
          ? t("group_policies.fields.allowed")
          : t("group_policies.fields.denied")}
      </LabelWithHint>
      <ModelEntryList
        entries={entries}
        onRemove={(entry) => setEntries(removeEntry(entries, entry))}
        emptyText={t("group_policies.noRule")}
        data-testid={`group-policy-${id}-entries`}
      />
      <ModelEntryPicker
        onAdd={(model, workspace) =>
          setEntries(addEntries(entries, [model], workspace))
        }
        data-testid={`group-policy-${id}-picker`}
      />
    </div>
  );

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle hint={t("group_policies.editHint")}>
            {t("group_policies.editTitle", { group: groupLabel })}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          {list("allowed", allowed, setAllowed)}
          {list("denied", denied, setDenied)}
          <div className="space-y-2">
            <LabelWithHint
              htmlFor="group-policy-pool-amount"
              hint={t("group_policies.pool.hint")}
            >
              {t("group_policies.pool.title")}
            </LabelWithHint>
            <TokenQuotaFields
              input={quota}
              id="group-policy-pool-amount"
              placeholder={t("group_policies.pool.placeholder")}
              testId="group-policy-pool"
            />
          </div>
          {error && (
            <Alert variant="destructive" data-testid="group-policy-error">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {t("buttons.cancel")}
          </Button>
          <Button
            type="button"
            disabled={saving || !quota.valid}
            onClick={() => onSave(allowed, denied, quota.quota())}
            data-testid="group-policy-save"
          >
            {saving && <LoadingIcon className="mr-2" />}
            {t("buttons.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
