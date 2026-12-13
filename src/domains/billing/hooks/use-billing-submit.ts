import { useNotification } from "@refinedev/core";
import { useState } from "react";
import { billingErrorMessage } from "@/domains/billing/lib/billing-errors";
import { useTranslation } from "@/foundation/lib/i18n";

/**
 * A form's billing write: `write` resolves to the success toast, then `done`
 * runs; a refusal shows inline as `saveError` and the form stays open.
 */
export const useBillingSubmit = (failedKey: string) => {
  const { t } = useTranslation();
  const { open: notify } = useNotification();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const submit = async (write: () => Promise<string>, done: () => void) => {
    setSaving(true);
    setSaveError("");
    try {
      const message = await write();
      notify?.({ type: "success", message });
      done();
    } catch (error) {
      setSaveError(billingErrorMessage(t, error, failedKey));
    } finally {
      setSaving(false);
    }
  };

  return { saving, saveError, submit };
};
