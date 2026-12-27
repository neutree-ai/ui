const validPart = /^[a-zA-Z0-9](?:[a-zA-Z0-9_.-]{0,61}[a-zA-Z0-9])?$/;

export function isValidNodeLabelPart(text: string) {
  return validPart.test(text);
}

export function nodeLabelEntries(labels?: Record<string, string> | null) {
  return Object.entries(labels ?? {})
    .filter(([key]) => isValidNodeLabelPart(key))
    .sort(([left], [right]) => left.localeCompare(right));
}

export function nodeLabelGroup(key: string) {
  if (key === "kubernetes.io/hostname") return 0;
  return key.startsWith("neutree.ai/") ? 1 : 2;
}

export function compareNodeLabels(left: string, right: string) {
  return (
    nodeLabelGroup(left) - nodeLabelGroup(right) || left.localeCompare(right)
  );
}
