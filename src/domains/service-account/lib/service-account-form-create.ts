import { isValidResourceName } from "@/foundation/role/validate";

/** The error key for a new application's name, trimmed; undefined when valid. */
export const createNameErrorKey = (name: string) => {
  const trimmed = name.trim();
  if (!trimmed) return "service_accounts.validation.nameRequired";
  if (trimmed.length > 63 || !isValidResourceName(trimmed))
    return "service_accounts.validation.nameFormat";
  return undefined;
};

/** The values a new application is created with: trimmed, the name standing in for a blank display name. */
export const createAccountValues = (values: {
  name: string;
  displayName: string;
  description: string;
}) => {
  const name = values.name.trim();
  return {
    name,
    displayName: values.displayName.trim() || name,
    description: values.description.trim(),
  };
};
