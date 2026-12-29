import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { scopeBadge } from "@/domains/gateway-policy/lib/policies";
import type { PolicyScope } from "@/domains/gateway-policy/types";
import { useTranslation } from "@/foundation/lib/i18n";

export type PolicySheetProps = {
  scope: PolicyScope | undefined;
  scopeFields?: ReactNode;
  onBack?: () => void;
  saving?: boolean;
  saveError?: string;
  onClose: () => void;
};

export function PolicySheetHeader({
  title,
  description,
  scope,
  onBack,
  saving,
}: Pick<PolicySheetProps, "scope" | "onBack" | "saving"> & {
  title: string;
  description: string;
}) {
  const { t } = useTranslation();
  const badge = scope && !onBack ? scopeBadge(scope, t) : undefined;
  return (
    <SheetHeader>
      <div className="flex flex-wrap items-center gap-2 pr-7">
        {onBack && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="-ml-1 size-8"
            disabled={saving}
            aria-label={t("gateway_policies.backToTypes")}
            onClick={onBack}
          >
            <ArrowLeft />
          </Button>
        )}
        <SheetTitle>{title}</SheetTitle>
        {badge && (
          <span className="flex min-w-0 items-center gap-1.5 text-sm">
            <Badge variant="secondary" className="shrink-0">
              {badge.label}
            </Badge>
            {badge.name && <span className="break-all">{badge.name}</span>}
          </span>
        )}
      </div>
      <SheetDescription>{description}</SheetDescription>
    </SheetHeader>
  );
}
