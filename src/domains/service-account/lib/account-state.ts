/** Whether an application takes new API keys: a disabled one does not. */
export const acceptsNewKeys = (account: {
  spec?: { disabled?: boolean | null } | null;
}): boolean => !account.spec?.disabled;

/**
 * The PATCH body that enables or disables an application. A composite PATCH
 * nulls the fields it leaves out, so the spec goes whole.
 */
export const disabledPatch = (
  account: { spec?: { description?: string | null } | null },
  disabled: boolean,
) => ({ spec: { description: account.spec?.description ?? "", disabled } });
