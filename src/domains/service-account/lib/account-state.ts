/** Whether an application takes new API keys: a disabled one does not. */
export const acceptsNewKeys = (account: {
  spec?: { disabled?: boolean | null } | null;
}): boolean => !account.spec?.disabled;
