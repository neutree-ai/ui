import { TableHead } from "@/components/ui/table";
import { InfoHint } from "@/foundation/scene/InfoHint";

/** A column head with the explanation of its figure. */
export const HintedHead = ({
  label,
  hint,
}: {
  label: string;
  hint: string;
}) => (
  <TableHead>
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {label}
      <InfoHint label={hint} />
    </span>
  </TableHead>
);
