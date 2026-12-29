import { useList } from "@refinedev/core";
import { Check, ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Loader } from "@/foundation/components/Loader";
import { useTranslation } from "@/foundation/lib/i18n";
import { policyError, targetOptions } from "../lib/policies";
import type { TargetKind } from "../types";

export function TargetPicker({
  workspace,
  target,
  counts,
  disabled,
  onSelect,
}: {
  workspace: string;
  target?: { kind: TargetKind; name: string };
  counts: Map<string, number>;
  disabled?: boolean;
  onSelect: (kind: TargetKind, name: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const label = target
    ? `${t(`gateway_policies.kind.${target.kind}`)} / ${target.name}`
    : t("gateway_policies.pick");
  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };
  const options = {
    meta: { workspaced: true, workspace, select: "metadata" },
    pagination: { mode: "off" as const },
    filters: [
      {
        field: "metadata->>deletion_timestamp",
        operator: "null" as const,
        value: null,
      },
    ],
    sorters: [{ field: "metadata->>name", order: "asc" as const }],
  };
  const endpoints = useList<{ metadata: { name: string } }>({
    ...options,
    resource: "endpoints",
  });
  const external = useList<{ metadata: { name: string } }>({
    ...options,
    resource: "external_endpoints",
  });

  const groups = [
    { kind: "endpoint", resource: endpoints },
    { kind: "external-endpoint", resource: external },
  ] as const;
  const loading = endpoints.isLoading || external.isLoading;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border p-3">
      <span className="text-sm font-medium">
        {t("gateway_policies.target")}
      </span>
      <Popover open={open} onOpenChange={changeOpen}>
        <PopoverTrigger asChild>
          <Button
            disabled={disabled}
            variant="outline"
            role="combobox"
            aria-label={label}
            aria-expanded={open}
            className="min-w-0 flex-1 justify-between"
          >
            <span className="truncate">{label}</span>
            <ChevronsUpDown className="size-4 shrink-0" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder={t("gateway_policies.searchTarget")}
              value={query}
              onValueChange={setQuery}
            />
            <CommandList className="scroll-pt-12">
              {loading ? (
                <Loader className="size-4" />
              ) : (
                <CommandEmpty>{t("gateway_policies.noTargets")}</CommandEmpty>
              )}
              {groups.map(({ kind, resource }) => {
                if (resource.error)
                  return (
                    <p key={kind} role="alert" className="p-2 text-sm">
                      {policyError(resource.error, t)}
                    </p>
                  );
                const matches = targetOptions(
                  kind,
                  resource.data?.data ?? [],
                  counts,
                  query,
                );
                if (!matches.length) return null;
                return (
                  <CommandGroup
                    key={kind}
                    heading={t(`gateway_policies.kind.${kind}`)}
                  >
                    {matches.map(({ name, count, key }) => (
                      <CommandItem
                        key={key}
                        value={key}
                        onSelect={() => {
                          onSelect(kind, name);
                          changeOpen(false);
                        }}
                      >
                        <span className="flex-1 break-all">{name}</span>
                        {count > 0 && (
                          <Badge variant="secondary">
                            {t("gateway_policies.directCount", { count })}
                          </Badge>
                        )}
                        {target?.kind === kind && target.name === name && (
                          <Check className="size-4" />
                        )}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                );
              })}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
