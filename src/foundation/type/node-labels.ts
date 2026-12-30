const validPart = /^[a-zA-Z0-9](?:[a-zA-Z0-9_.-]{0,61}[a-zA-Z0-9])?$/;

export function isValidNodeLabelPart(text: string) {
  return validPart.test(text);
}

export function nodeLabelEntries(labels?: Record<string, string> | null) {
  return Object.entries(labels ?? {})
    .filter(([key]) => isValidNodeLabelPart(key))
    .sort(([left], [right]) => left.localeCompare(right));
}
