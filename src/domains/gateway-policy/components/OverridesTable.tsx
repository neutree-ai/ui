import { useState } from "react";
import { Link } from "react-router-dom";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { policyCount } from "@/domains/gateway-policy/lib/chain";
import { overrides, stageCounts } from "@/domains/gateway-policy/lib/policies";
import type {
  GatewayPolicy,
  PolicyChain,
} from "@/domains/gateway-policy/types";
import { useTranslation } from "@/foundation/lib/i18n";

export function ChainSummary({
  chain,
  showIds = false,
}: {
  chain: PolicyChain;
  showIds?: boolean;
}) {
  const { t } = useTranslation();
  const counts = stageCounts(chain);
  const total = policyCount(chain);
  return (
    <span className="break-words text-sm text-muted-foreground">
      {counts.length
        ? `${t("gateway_policies.policyCount", { count: total })} · ${counts
            .map(
              ({ stage, count, ids }) =>
                t(`gateway_policies.stages.${stage}`) +
                " " +
                count +
                (showIds ? ` (${ids})` : ""),
            )
            .join(" · ")}`
        : t("gateway_policies.empty")}
    </span>
  );
}

export function OverridesTable({ rows }: { rows: GatewayPolicy[] }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState("");
  const matches = overrides(rows, filter);
  return (
    <section className="space-y-3 border-t pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{t("gateway_policies.overrides")}</h2>
        <Input
          className="max-w-sm"
          value={filter}
          aria-label={t("gateway_policies.filter")}
          placeholder={t("gateway_policies.filter")}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("common.fields.workspace")}</TableHead>
            <TableHead>{t("gateway_policies.target")}</TableHead>
            <TableHead>{t("gateway_policies.counts")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {matches.map(
            ({ id, workspace, workspaceLink, kind, target, chain, link }) => (
              <TableRow key={id}>
                <TableCell>
                  <Link
                    className="text-primary hover:underline"
                    to={workspaceLink}
                  >
                    {workspace}
                  </Link>
                </TableCell>
                <TableCell>
                  <Link className="hover:underline" to={link}>
                    {kind
                      ? `${t(`gateway_policies.kind.${kind}`)} / ${target}`
                      : t("gateway_policies.workspace")}
                  </Link>
                </TableCell>
                <TableCell>
                  <ChainSummary chain={chain} />
                </TableCell>
              </TableRow>
            ),
          )}
          {!matches.length && (
            <TableRow>
              <TableCell
                colSpan={3}
                className="text-center text-muted-foreground"
              >
                {t("gateway_policies.noOverrides")}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </section>
  );
}
