export const bytes = new TextEncoder();
export const headerToken = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
export function validFieldValue(value: string) {
  const encoded = bytes.encode(value);
  return (
    encoded.length <= 8192 &&
    !encoded.some((b) => (b < 32 && b !== 9) || b === 127)
  );
}
export function idError(id: string, otherIds: string[]) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/.test(id)) return "id";
  if (otherIds.includes(id)) return "duplicate";
}
