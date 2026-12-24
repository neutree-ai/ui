import { FieldValue } from "@/foundation/type/FieldValue";
import { serverLocaleLabel } from "./server-locales";
import { useServerLocales } from "./use-server-locales";

/** A stored locale code as people read it. */
export function ServerLocaleName({
  code,
}: {
  code: string | null | undefined;
}) {
  const { locales } = useServerLocales();
  return <FieldValue value={serverLocaleLabel(locales, code)} />;
}
