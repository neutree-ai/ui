import { useMemo, useRef, useState } from "react";

// Define schema types
type SchemaPropertyType =
  | "string"
  | "number"
  | "boolean"
  | "integer"
  | "float"
  | "object"
  | "array";

export interface SchemaProperty {
  type: SchemaPropertyType | SchemaPropertyType[];
  title?: string;
  description?: string;
  pattern?: string;
}

export interface Schema {
  [key: string]: SchemaProperty;
}

export interface EditingRow {
  id: string;
  key: string;
  value: string;
}

const INVALID_JSON_ERROR = "components.variablesInput.invalidJsonValue";
const INVALID_LITERAL_ERROR = "components.variablesInput.invalidJsonLiteral";
const INVALID_PATTERN_ERROR = "components.variablesInput.invalidPatternValue";

export const INCOMPLETE_ROW_ERROR = "components.variablesInput.incompleteRow";
export const DUPLICATE_KEY_ERROR = "components.variablesInput.duplicateKey";

/**
 * Why a strict draft row cannot be saved: half filled (reported only when
 * `final`, so a row being typed is left alone) or a key already in `taken`.
 * An empty row has no error and is ignored.
 */
const strictDraftRowError = (
  row: Pick<EditingRow, "key" | "value">,
  taken: (key: string) => boolean,
  final: boolean,
): string | undefined => {
  const key = row.key.trim();
  const hasValue = row.value.trim() !== "";
  if (!key && !hasValue) return undefined;
  if (!key || !hasValue) return final ? INCOMPLETE_ROW_ERROR : undefined;
  return taken(key) ? DUPLICATE_KEY_ERROR : undefined;
};

let nextEditingRowId = 0;

const createEditingRow = (): EditingRow => ({
  id: `editing-row-${nextEditingRowId++}`,
  key: "",
  value: "",
});

const getDefaultValueForType = (
  type: SchemaPropertyType | SchemaPropertyType[],
): string => {
  if (Array.isArray(type)) return "";

  switch (type) {
    case "boolean":
      return "false";
    case "number":
    case "float":
    case "integer":
      return "0";
    case "object":
      return "{}";
    case "array":
      return "[]";
    default:
      return "";
  }
};

export interface VariableOptions {
  schema?: Schema;
  unknownValueMode?: "string" | "json";
  validateKey?: (key: string) => string | undefined;
  validateValue?: (value: unknown) => string | undefined;
}

interface UseVariablesInputProps extends VariableOptions {
  value?: Record<string, unknown>;
  onChange?: (value: Record<string, unknown>) => void;
  /** Trim keys and refuse a half-filled or repeated row instead of dropping it. */
  strict?: boolean;
}

export function useVariablesInput({
  value = {},
  onChange = () => {},
  schema = {},
  strict = false,
  unknownValueMode = "string",
  validateKey,
  validateValue,
}: UseVariablesInputProps) {
  const [editingRows, setEditingRows] = useState<EditingRow[]>(() => [
    createEditingRow(),
  ]);
  const editingRowsRef = useRef(editingRows);
  const [editingRowErrors, setEditingRowErrors] = useState<
    Record<string, string>
  >({});

  const updateEditingRows = (
    updater: EditingRow[] | ((prev: EditingRow[]) => EditingRow[]),
  ) => {
    setEditingRows((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      editingRowsRef.current = next;
      return next;
    });
  };

  const availableSchemaKeys = useMemo(() => {
    const usedKeys = Object.keys(value);
    const schemaKeys = Object.keys(schema);
    return schemaKeys.filter((key) => !usedKeys.includes(key));
  }, [value, schema]);

  const schemaKeyOptions = useMemo(() => {
    return availableSchemaKeys.map((key) => ({
      label: schema[key]?.title || key,
      value: key,
    }));
  }, [availableSchemaKeys, schema]);

  const handleAddNewRow = () => {
    updateEditingRows((prev) => [...prev, createEditingRow()]);
  };

  const handleEditingKeyChange = (id: string, newKey: string) => {
    setEditingRowErrors((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    updateEditingRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;

        // If the new key exists in schema, auto-fill default value based on type
        if (unknownValueMode === "string" && Object.hasOwn(schema, newKey)) {
          const defaultValue = getDefaultValueForType(schema[newKey].type);

          return { ...row, key: newKey, value: defaultValue };
        }

        return { ...row, key: newKey };
      }),
    );
  };

  const handleEditingValueChange = (id: string, newValue: string) => {
    setEditingRowErrors((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    updateEditingRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, value: newValue } : row)),
    );
  };

  const parseValue = (key: string, raw: string) => {
    const property = Object.hasOwn(schema, key) ? schema[key] : undefined;
    const type = property?.type;
    if (property?.pattern && !new RegExp(property.pattern).test(raw)) {
      return { error: INVALID_PATTERN_ERROR };
    }

    let parsed: unknown = raw;
    if (
      type === "object" ||
      type === "array" ||
      (!type && unknownValueMode === "json")
    ) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        return { error: type ? INVALID_JSON_ERROR : INVALID_LITERAL_ERROR };
      }
      if (
        (type === "array" && !Array.isArray(parsed)) ||
        (type === "object" &&
          (!parsed || typeof parsed !== "object" || Array.isArray(parsed)))
      )
        return { error: INVALID_JSON_ERROR };
    } else if (type === "number" || type === "float" || type === "integer") {
      if (unknownValueMode === "string") {
        if (!raw) return { value: "" };
        parsed =
          type === "integer"
            ? Number.parseInt(raw, 10)
            : Number.parseFloat(raw);
        return Number.isNaN(parsed)
          ? { error: INVALID_PATTERN_ERROR }
          : { value: parsed };
      }
      parsed = Number(raw);
      if (
        !raw.trim() ||
        !Number.isFinite(parsed) ||
        (type === "integer" && !Number.isInteger(parsed))
      ) {
        return { error: INVALID_PATTERN_ERROR };
      }
    } else if (type === "boolean") {
      parsed = raw === "true";
    }
    return { value: parsed, error: validateValue?.(parsed) };
  };

  /** Saves the rows that are ready; `final` (submitting) also reports the unfinished ones. */
  const saveEditingRows = (
    ids: string[],
    { final = false }: { final?: boolean } = {},
  ): boolean => {
    const rowsById = new Map(
      editingRowsRef.current.map((row) => [row.id, row]),
    );
    const nextValue: Record<string, unknown> = Object.assign(
      Object.create(null),
      value,
    );
    const savedIds = new Set<string>();
    const nextErrors: Record<string, string> = {};

    for (const id of ids) {
      const found = rowsById.get(id);
      if (!found) continue;
      const row = strict ? { ...found, key: found.key.trim() } : found;
      if (!row.key && !row.value) continue;
      if (strict) {
        const error = strictDraftRowError(
          row,
          (key) => Object.hasOwn(nextValue, key),
          final,
        );
        if (error) {
          nextErrors[id] = error;
          continue;
        }
      }
      const keyError = validateKey?.(row.key);
      if (keyError) {
        nextErrors[id] = keyError;
        continue;
      }
      if (
        unknownValueMode === "string" &&
        (!row.key.trim() || !row.value.trim())
      )
        continue;
      if (Object.hasOwn(nextValue, row.key)) {
        if (unknownValueMode === "json") nextErrors[id] = DUPLICATE_KEY_ERROR;
        continue;
      }
      if (!row.value.trim()) {
        nextErrors[id] = "components.variablesInput.valueRequired";
        continue;
      }
      const result = parseValue(row.key, row.value);
      if (result.error) {
        nextErrors[id] = result.error;
        continue;
      }
      nextValue[row.key] = result.value;
      savedIds.add(id);
    }

    if (Object.keys(nextErrors).length > 0) {
      setEditingRowErrors((errors) => ({
        ...errors,
        ...nextErrors,
      }));
    }

    if (savedIds.size > 0) {
      onChange({ ...nextValue });
      updateEditingRows((prev) => {
        const remainingRows = prev.filter((row) => !savedIds.has(row.id));
        if (remainingRows.length === 0) {
          return [createEditingRow()];
        }
        return remainingRows;
      });
    }

    return Object.keys(nextErrors).length === 0;
  };

  const saveEditingRow = (id: string): boolean => {
    return saveEditingRows([id]);
  };

  const handleEditingRowBlur = (id: string) => {
    // Use setTimeout to allow dropdown clicks to complete first
    setTimeout(() => {
      saveEditingRow(id);
    }, 200);
  };

  const handleRemoveEditingRow = (id: string) => {
    updateEditingRows((prev) => {
      const remainingRows = prev.filter((r) => r.id !== id);
      setEditingRowErrors((errors) => {
        if (!errors[id]) return errors;
        const next = { ...errors };
        delete next[id];
        return next;
      });
      // Always keep at least one empty editing row
      if (remainingRows.length === 0) {
        return [createEditingRow()];
      }
      return remainingRows;
    });
  };

  const handleRemoveVariable = (key: string) => {
    const updatedVariables = { ...value };
    delete updatedVariables[key];
    onChange(updatedVariables);
  };

  const handleUpdateValue = (key: string, newVal: unknown) => {
    onChange({
      ...value,
      [key]: newVal,
    });
  };

  return {
    // State
    editingRows,
    editingRowErrors,
    availableSchemaKeys,
    schemaKeyOptions,

    // Methods
    parseValue,
    handleAddNewRow,
    handleEditingKeyChange,
    handleEditingValueChange,
    handleEditingRowBlur,
    handleRemoveEditingRow,
    handleRemoveVariable,
    handleUpdateValue,
    saveEditingRow,
    saveEditingRows,
  };
}
