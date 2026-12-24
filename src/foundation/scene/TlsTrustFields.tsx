import type { UseFormReturn } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/foundation/lib/i18n";
import { isPemBundleOrEmpty } from "@/foundation/role/validate";
import { FormFieldGroup } from "@/foundation/scene/FormFieldGroup";

/**
 * The two TLS trust fields of an outbound HTTPS target: `<prefix>.insecure_skip_verify`
 * and `<prefix>.ca_cert`. `validatePem` refuses a CA that is not a PEM certificate.
 */
export function TlsTrustFields({
  form,
  prefix,
  validatePem = false,
}: {
  // biome-ignore lint/suspicious/noExplicitAny: each caller owns its form type.
  form: UseFormReturn<any>;
  prefix: string;
  validatePem?: boolean;
}) {
  const { t } = useTranslation();
  const skipName = `${prefix}.insecure_skip_verify`;
  return (
    <>
      <FormFieldGroup
        {...form}
        name={skipName}
        label={t("common.tls.insecureSkipVerify")}
        description={t("common.tls.insecureSkipVerifyHint")}
        isCheckbox
        className="col-span-4"
      >
        <Checkbox
          checked={form.watch(skipName) === true}
          onCheckedChange={(checked) =>
            form.setValue(skipName, checked === true, { shouldDirty: true })
          }
        />
      </FormFieldGroup>
      <FormFieldGroup
        {...form}
        name={`${prefix}.ca_cert`}
        label={t("common.tls.caCert")}
        description={t("common.tls.caCertHint")}
        className="col-span-4"
        rules={
          validatePem
            ? {
                validate: (value: string) =>
                  isPemBundleOrEmpty(value) || t("common.tls.pemInvalid"),
              }
            : undefined
        }
      >
        <Textarea
          rows={4}
          className="font-mono text-xs"
          placeholder="-----BEGIN CERTIFICATE-----"
        />
      </FormFieldGroup>
    </>
  );
}
