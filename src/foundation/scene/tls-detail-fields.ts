import { type DetailField, field } from "@/foundation/scene/detail-field";

type TlsTrust = { ca_cert?: string; insecure_skip_verify?: boolean };

/** The detail rows for `TlsTrustFields`: the skip flag, and whether a CA is set. */
export const tlsDetailFields = <T>(
  tls: (record: T) => TlsTrust | null | undefined,
): DetailField<T>[] => [
  field(
    "common.tls.insecureSkipVerify",
    (record) => tls(record)?.insecure_skip_verify ?? false,
  ),
  field("common.tls.caCert", (record, t) =>
    tls(record)?.ca_cert ? t("common.tls.set") : t("common.tls.notSet"),
  ),
];
