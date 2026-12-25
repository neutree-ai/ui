export function nodeLabelGroup(key: string) {
  if (key === "kubernetes.io/hostname") return 0;
  return key.startsWith("neutree.ai/") ? 1 : 2;
}

export function compareNodeLabels(left: string, right: string) {
  return (
    nodeLabelGroup(left) - nodeLabelGroup(right) || left.localeCompare(right)
  );
}

export function groupedNodeLabels(labels?: Record<string, string> | null) {
  const entries = Object.entries(labels ?? {}).sort(([left], [right]) =>
    compareNodeLabels(left, right),
  );
  return {
    primary: entries.filter(([key]) => nodeLabelGroup(key) < 2),
    others: entries.filter(([key]) => nodeLabelGroup(key) === 2),
  };
}
