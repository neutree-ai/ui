import { EmptyValue } from "@/foundation/type/EmptyValue";

/** A number as text, or the empty value when there is none. */
export const Figure = ({
  value,
  format,
}: {
  value: number | null | undefined;
  format: (value: number) => string;
}) => (value == null ? <EmptyValue /> : <>{format(value)}</>);
