import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import type { EndpointRequestCapacity } from "@/domains/endpoint/lib/endpoint-form-capacity";
import {
  groupPlacementDevices,
  nodeLabelChoices,
  normalizePlacement,
  type placementDevices,
  toggleDevice,
} from "@/domains/endpoint/lib/placement";
import type { EndpointPlacement } from "@/domains/endpoint/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { FormCombobox } from "@/foundation/role/FormCombobox";
import { formatToDecimal } from "@/foundation/role/unit";
import { nodeLabelGroup } from "@/foundation/type/node-labels";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";
import type { ClusterResourceInfo } from "@/foundation/types/resource-types";

type PlacementProps = {
  value?: EndpointPlacement | null;
  onChange: (next: EndpointPlacement | null) => void;
  nodes: ClusterResourceInfo["node_resources"] | undefined;
  devices: ReturnType<typeof placementDevices>;
  request: EndpointRequestCapacity;
  replicas: number;
  product?: string;
};

function LabelPicker({
  nodes,
  value,
  onChange,
}: Pick<PlacementProps, "nodes" | "value" | "onChange">) {
  const { t } = useTranslation();
  const [key, setKey] = useState("");
  const [picked, setPicked] = useState("");
  const labels = value?.node_selector ?? {};
  const choices = nodeLabelChoices(nodes, labels, key);
  const keys = choices.keys.map((name) => ({ label: name, value: name }));
  const values = choices.values.map(([text, count]) => ({
    value: `=${text}`,
    label: text || t("clusters.fields.emptyLabelValue"),
    description: t("endpoints.placement.valueMatches", { count }),
  }));
  const ready = values.some((option) => option.value === picked);
  const text = picked.slice(1);
  const replace = Object.hasOwn(labels, key);
  const reset = (name: string) => {
    setKey(name);
    setPicked("");
  };
  const update = (next: Record<string, string>) => {
    onChange(normalizePlacement({ ...value, node_selector: next }));
    reset("");
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="text-sm font-medium">
          {t("endpoints.placement.labels")}
        </span>
        <span className="text-xs text-muted-foreground">
          {t("endpoints.placement.allLabels")}
        </span>
      </div>
      {Object.keys(labels).length > 0 && (
        <div className="flex flex-wrap gap-2">
          {Object.entries(labels).map(([name, content]) => (
            <Button
              key={name}
              type="button"
              variant="secondary"
              size="sm"
              className="h-auto max-w-full whitespace-normal break-all"
              aria-label={t("endpoints.placement.remove", { name })}
              onClick={() => {
                const next = { ...labels };
                delete next[name];
                update(next);
              }}
            >
              {name}={content || t("clusters.fields.emptyLabelValue")} ×
            </Button>
          ))}
        </div>
      )}
      <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]">
        <FormCombobox
          asField={false}
          placeholder={t("endpoints.placement.key")}
          disabled={!keys.length}
          value={keys.some((option) => option.value === key) ? key : ""}
          options={keys}
          renderOption={(option) => (
            <span className="flex w-full items-center justify-between gap-2">
              <span className="break-all">{option.label}</span>
              {nodeLabelGroup(String(option.value)) < 2 && (
                <span className="shrink-0 text-xs text-primary">
                  {nodeLabelGroup(String(option.value)) === 0
                    ? t("endpoints.placement.hostname")
                    : t("endpoints.placement.neutree")}
                </span>
              )}
            </span>
          )}
          onChange={(next) => reset(String(next))}
        />
        <FormCombobox
          asField={false}
          disabled={!key || !values.length}
          placeholder={
            key && !values.length
              ? t("endpoints.placement.noValues")
              : t("endpoints.placement.value")
          }
          value={ready ? picked : ""}
          options={values}
          onChange={(next) => setPicked(String(next))}
        />
        <Button
          type="button"
          variant="outline"
          disabled={!ready || (replace && labels[key] === text)}
          onClick={() => update({ ...labels, [key]: text })}
        >
          {replace
            ? t("endpoints.placement.replace")
            : t("endpoints.placement.add")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {!choices.complete ? (
          t("endpoints.placement.unknownLabels")
        ) : !choices.matches.length ? (
          <span className="text-destructive">
            {t("endpoints.placement.noMatches")}
          </span>
        ) : (
          t("endpoints.placement.matches", {
            count: choices.matches.length,
            total: choices.total,
            nodes:
              choices.matches.slice(0, 3).join(", ") +
              (choices.matches.length > 3 ? "…" : ""),
          })
        )}
      </p>
    </>
  );
}

function DevicePicker({
  devices,
  value,
  onChange,
  request,
  replicas,
  product,
}: Omit<PlacementProps, "nodes">) {
  const { t } = useTranslation();
  const prefix = useId();
  const [search, setSearch] = useState("");
  const [onlySelected, setOnlySelected] = useState(false);
  const [active, setActive] = useState("");
  const [selecting, setSelecting] = useState(false);
  const selected = devices.filter((device) => device.selected);
  const manual = selected.length > 0 || selecting;
  const groups = groupPlacementDevices(devices, search, onlySelected);
  const current =
    groups.find(([node]) => node === active) ??
    groups.find(([, group]) => group.selected) ??
    groups[0];
  const clear = () => {
    setSelecting(false);
    setOnlySelected(false);
    setSearch("");
    setActive("");
    onChange(normalizePlacement({ node_selector: value?.node_selector }));
  };
  const toggle = (device: PlacementProps["devices"][number]) => {
    if (device.selected && selected.length === 1) {
      clear();
      return;
    }
    setSelecting(false);
    onChange(toggleDevice(value, device.node, device.id));
  };
  const cardName = (device: PlacementProps["devices"][number]) =>
    device.order == null
      ? device.id
      : t("endpoints.placement.card", { index: device.order });
  const excluded = selected.some((device) => device.excluded);
  const count = selected.filter(
    (device) => !device.excluded && !device.unavailable,
  ).length;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">
          {t("endpoints.placement.devices")}
        </span>
        <SegmentedControl
          ariaLabel={t("endpoints.placement.devices")}
          value={manual ? "manual" : "auto"}
          onValueChange={(mode) =>
            mode === "manual" ? setSelecting(true) : clear()
          }
          items={[
            { value: "auto", label: t("endpoints.placement.auto") },
            { value: "manual", label: t("endpoints.placement.manual") },
          ]}
        />
      </div>
      <div className="space-y-1 rounded-md bg-muted/50 p-3 text-sm">
        <div className="font-medium">
          {t("endpoints.placement.request", {
            product,
            replicas,
            amount: request.gpuUsage,
            total: replicas * request.gpuUsage,
            mode: request.isVgpuAllocationMode
              ? t("endpoints.fields.vgpu")
              : t("endpoints.fields.fullGpu"),
          })}
        </div>
        {request.isVgpuAllocationMode && (
          <p className="text-xs text-muted-foreground">
            {t("endpoints.placement.parentCard")}
            {request.effectiveVgpuMemoryMiB != null &&
              ` · ${request.effectiveVgpuMemoryMiB / 1024} ${t("endpoints.options.gib")}`}
            {request.vgpuCoreUnitsPerCard > 0 &&
              ` · ${request.vgpuCoreUnitsPerCard}%`}
          </p>
        )}
      </div>
      {manual ? (
        <>
          <div className="flex items-center gap-2">
            <Input
              type="search"
              aria-label={t("endpoints.placement.search")}
              placeholder={t("endpoints.placement.search")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <label
              htmlFor={`${prefix}-only`}
              className="flex shrink-0 items-center gap-2 text-xs"
            >
              <Checkbox
                id={`${prefix}-only`}
                checked={onlySelected}
                onCheckedChange={(state) => setOnlySelected(state === true)}
              />
              {t("endpoints.placement.onlySelected")}
            </label>
          </div>
          <div className="grid grid-cols-[minmax(100px,1fr)_2fr] overflow-hidden rounded-md border text-xs">
            <div className="max-h-60 overflow-auto border-r bg-muted/30 p-1">
              {groups.map(([node, group]) => (
                <button
                  key={node}
                  type="button"
                  aria-pressed={current?.[0] === node}
                  className="flex w-full justify-between gap-1 rounded px-2 py-2 text-left hover:bg-muted aria-pressed:bg-primary/10 aria-pressed:text-primary"
                  onClick={() => setActive(node)}
                >
                  <span className="break-all">{node}</span>
                  <span>
                    {group.selected}/{group.total}
                  </span>
                </button>
              ))}
            </div>
            <div className="max-h-60 divide-y overflow-auto">
              {!current && (
                <p className="p-3 text-muted-foreground">
                  {t("endpoints.placement.noDevices")}
                </p>
              )}
              {current?.[1].visible.map((device) => (
                <label
                  key={`${device.node}/${device.id}`}
                  htmlFor={`${prefix}-${device.node}-${device.id}`}
                  className="flex cursor-pointer items-center gap-2 px-3 py-2 hover:bg-muted/40"
                >
                  <Checkbox
                    id={`${prefix}-${device.node}-${device.id}`}
                    aria-label={`${device.node} · ${device.id}`}
                    disabled={!device.selected && device.unavailable}
                    checked={device.selected}
                    onCheckedChange={() => toggle(device)}
                  />
                  <span className="min-w-0 flex-1 break-all">
                    <span className="flex flex-wrap justify-between gap-1">
                      <span className="font-medium">{cardName(device)}</span>
                      {device.unavailable || device.excluded ? (
                        <span className="text-destructive">
                          {device.unavailable
                            ? t("endpoints.placement.unavailable")
                            : t("endpoints.placement.excluded")}
                        </span>
                      ) : device.busy ? (
                        <span className="text-amber-700 dark:text-amber-300">
                          {t("endpoints.placement.busy")}
                        </span>
                      ) : null}
                    </span>
                    {device.order != null && (
                      <span className="block text-muted-foreground">
                        {device.id}
                      </span>
                    )}
                    {device.freeGiB != null && (
                      <span className="text-muted-foreground">
                        {t("endpoints.placement.freeMemory", {
                          amount: formatToDecimal(device.freeGiB, 1),
                        })}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
            <span>
              {t("endpoints.placement.selected", {
                nodes: value?.device_selector?.length ?? 0,
                total: selected.length,
                count,
              })}
            </span>
            <button className="text-primary" type="button" onClick={clear}>
              {t("endpoints.placement.clearDevices")}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {selected.map((device) => (
              <button
                type="button"
                key={`${device.node}/${device.id}`}
                title={device.id}
                className="max-w-full break-all rounded bg-primary/10 px-2 py-1 text-xs text-primary"
                onClick={() => toggle(device)}
              >
                {device.node} / {cardName(device)} ×
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {excluded ? (
              <span className={count === 0 ? "text-destructive" : undefined}>
                {t("endpoints.placement.outside")}
              </span>
            ) : !selected.length ? (
              t("endpoints.placement.empty")
            ) : selected.some((device) => device.busy) ? (
              t("endpoints.placement.wait")
            ) : (
              t("endpoints.placement.hint")
            )}
          </p>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t("endpoints.placement.automaticHint")}
        </p>
      )}
    </>
  );
}

export function EndpointPlacementFields(props: PlacementProps) {
  const { t } = useTranslation();
  const { value, onChange, devices, product } = props;
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="text-sm font-semibold">
        {t("endpoints.placement.title")}
      </legend>
      <LabelPicker
        key={JSON.stringify(value?.node_selector)}
        nodes={props.nodes}
        value={value}
        onChange={onChange}
      />
      {devices.length > 0 ? (
        <DevicePicker {...props} key={product} />
      ) : (
        <p className="text-xs text-muted-foreground">
          {props.request.gpuUsage > 0
            ? t("endpoints.placement.noInventory")
            : t("endpoints.placement.requiresCards")}
        </p>
      )}
      {value && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => onChange(null)}
        >
          {t("endpoints.placement.clear")}
        </Button>
      )}
    </fieldset>
  );
}
