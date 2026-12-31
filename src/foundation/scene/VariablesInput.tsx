import { Plus, Trash } from "lucide-react";
import React, {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal, flushSync } from "react-dom";
import {
  type FieldPath,
  type FieldValues,
  useFormContext,
} from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ResourceFormSubmitContext } from "@/foundation/scene/resource-form-submit-context";
import {
  type EditingRow,
  type SchemaProperty,
  useVariablesInput,
  type VariableOptions,
} from "@/foundation/scene/use-variables-input";

type TextControlProps = {
  value: string | number;
  placeholder?: string;
  "aria-invalid": boolean;
  onChange: (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => void;
  onBlur: () => void;
};

/** What an overriding input is handed: the current value and a way to replace it. */
interface VariableValueInputProps {
  value: string;
  onChange: (value: string) => void;
}

/**
 * Replacement inputs for particular argument keys.
 *
 * Which key deserves which input is the caller's judgement, not this
 * component's: an input that has to reach an API belongs to whoever knows which
 * API, and which arguments an engine has is knowledge this generic key/value
 * editor has no business holding.
 */
type VariableValueInputs = Record<
  string,
  (props: VariableValueInputProps) => React.ReactNode
>;

interface VariablesInputProps extends VariableOptions {
  name?: string;
  value?: Record<string, unknown> | null;
  onChange?: (value: Record<string, unknown>) => void;
  title?: string;
  onInvalidSubmit?: () => void;
  valueInputs?: VariableValueInputs;
  /** Trim keys, and block submit on a half-filled or repeated row instead of dropping it. */
  strict?: boolean;
  field?: {
    value?: Record<string, unknown>;
    onChange?: (value: Record<string, unknown>) => void;
  };
}

export const VariablesInput = React.forwardRef<
  HTMLTableElement,
  VariablesInputProps
>((props, ref) => {
  const {
    name,
    value,
    onChange,
    schema = {},
    valueInputs = {},
    strict = false,
    field,
    unknownValueMode = "string",
    validateKey,
    validateValue,
    onInvalidSubmit,
  } = props;
  const { t } = useTranslation();
  const form = useFormContext<FieldValues>();
  const submitContext = useContext(ResourceFormSubmitContext);

  // Handle both direct props and field props
  // Ensure we always have a valid object, even if the field value is null
  const actualValue =
    field?.value !== undefined ? field.value || {} : value || {};
  const actualOnChange = field?.onChange || onChange;

  const {
    editingRows,
    editingRowErrors,
    parseValue,
    schemaKeyOptions,
    handleAddNewRow,
    handleEditingKeyChange,
    handleEditingValueChange,
    handleRemoveEditingRow,
    handleRemoveVariable,
    handleUpdateValue,
    saveEditingRow,
    saveEditingRows,
  } = useVariablesInput({
    value: actualValue,
    onChange: actualOnChange,
    schema,
    strict,
    unknownValueMode,
    validateKey,
    validateValue,
  });

  // Track which editing row is focused
  const [focusedRowId, setFocusedRowId] = useState<string | null>(null);

  // Track input refs and dropdown position for portal
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const hasManagedJsonErrorRef = useRef(false);
  const [dropdownPosition, setDropdownPosition] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  // Saved rows' text as typed, while it differs from the value it stands for.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const prevActualValueRef = useRef<Record<string, unknown>>(actualValue);
  const jsonMode = unknownValueMode === "json";
  const errors: Record<string, string> = Object.create(null);
  for (const [key, val] of Object.entries(actualValue)) {
    const property = schema[key];
    let error = validateValue?.(val);
    if (Object.hasOwn(drafts, key)) {
      error = parseValue(key, drafts[key]).error;
    } else if (
      property?.pattern ||
      (typeof val === "string" &&
        (property?.type === "array" || property?.type === "object"))
    ) {
      error = parseValue(key, String(val ?? "")).error;
    }
    error = validateKey?.(key) || error;
    if (error) errors[key] = error;
  }
  const existingError = Object.values(errors)[0];
  const errorKey = existingError || Object.values(editingRowErrors)[0];

  // The context object is new on every form render, while its methods are
  // stable; depending on the object would set the error again on each render.
  const setError = form?.setError;
  const clearErrors = form?.clearErrors;

  const saveEditingRowNow = (id: string) => {
    flushSync(() => {
      saveEditingRow(id);
    });
  };

  const commitReadyDraftRow = (id: string, key: string) => {
    if (
      !jsonMode &&
      Object.hasOwn(schema, key) &&
      !Object.hasOwn(valueInputs, key)
    ) {
      saveEditingRowNow(id);
    }
  };

  useEffect(() => {
    if (!name || !setError || !clearErrors) return;
    if (errorKey) {
      hasManagedJsonErrorRef.current = true;
      setError(name as FieldPath<FieldValues>, {
        type: "manual",
        message: t(errorKey),
      });
    } else if (hasManagedJsonErrorRef.current) {
      hasManagedJsonErrorRef.current = false;
      clearErrors(name as FieldPath<FieldValues>);
    }
  }, [errorKey, setError, clearErrors, name, t]);

  useLayoutEffect(() => {
    return submitContext?.registerBeforeSubmit(() => {
      let isValid = true;
      flushSync(() => {
        isValid = saveEditingRows(
          editingRows.map((row) => row.id),
          { final: true },
        );
      });
      if (!isValid || existingError) {
        onInvalidSubmit?.();
        return false;
      }
      return true;
    });
  }, [
    editingRows,
    existingError,
    onInvalidSubmit,
    saveEditingRows,
    submitContext,
  ]);

  const clearDraft = (key: string) => {
    setDrafts((prev) => {
      if (!Object.hasOwn(prev, key)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const editValue = (key: string, raw: string) => {
    const result = parseValue(key, raw);
    if (
      result.error ||
      (!schema[key]?.pattern &&
        (jsonMode ||
          schema[key]?.type === "array" ||
          schema[key]?.type === "object"))
    ) {
      setDrafts((prev) => ({ ...prev, [key]: raw }));
    } else {
      clearDraft(key);
    }
    if (!result.error) handleUpdateValue(key, result.value);
  };

  // A draft goes when its key does, and a pattern draft (kept only while it is
  // invalid) also when its value is replaced from outside.
  useEffect(() => {
    const prevActualValue = prevActualValueRef.current;
    prevActualValueRef.current = actualValue;
    setDrafts((prev) => {
      const kept = Object.entries(prev).filter(
        ([key]) =>
          Object.hasOwn(actualValue, key) &&
          !(schema[key]?.pattern && prevActualValue[key] !== actualValue[key]),
      );
      return kept.length === Object.keys(prev).length
        ? prev
        : Object.fromEntries(kept);
    });
  }, [actualValue, schema]);

  const formatPrimitiveValue = (val: unknown) => {
    if (typeof val === "string" || typeof val === "number") return val;
    return val == null ? "" : String(val);
  };

  // Calculate dropdown position when focused row changes
  useEffect(() => {
    if (focusedRowId && inputRefs.current[focusedRowId]) {
      const input = inputRefs.current[focusedRowId];
      if (input) {
        const rect = input.getBoundingClientRect();
        setDropdownPosition({
          top: rect.bottom + window.scrollY,
          left: rect.left + window.scrollX,
          width: rect.width,
        });
      }
    } else {
      setDropdownPosition(null);
    }
  }, [focusedRowId]);

  /** The text input a type is typed into: JSON text for containers, else one line. */
  const renderTextControl = (
    type: SchemaProperty["type"] | undefined,
    inputProps: TextControlProps,
  ) => {
    if (type === "array" || type === "object") {
      return (
        <Textarea
          {...inputProps}
          className="min-h-24 w-full font-mono text-sm"
        />
      );
    }
    const numeric = type === "integer" || type === "float" || type === "number";
    return (
      <Input
        {...inputProps}
        type={numeric ? "number" : "text"}
        step={numeric ? (type === "integer" ? "1" : "any") : undefined}
        className="w-full"
      />
    );
  };

  // Render appropriate input based on schema type for existing variables
  const renderValueInput = (key: string, val: unknown) => {
    const type = Object.hasOwn(schema, key) ? schema[key].type : undefined;
    const override =
      Object.hasOwn(schema, key) &&
      Object.hasOwn(valueInputs, key) &&
      valueInputs[key];
    if (override) {
      return override({
        value: String(formatPrimitiveValue(val)),
        onChange: (next) => handleUpdateValue(key, next),
      });
    }
    if (type === "boolean") {
      return (
        <Checkbox
          checked={Boolean(val)}
          onCheckedChange={(checked) => handleUpdateValue(key, checked)}
        />
      );
    }

    const container = type === "array" || type === "object";
    const literal = !type && jsonMode;
    const text = container
      ? typeof val === "string"
        ? val
        : JSON.stringify(val, null, 2)
      : literal
        ? JSON.stringify(val)
        : formatPrimitiveValue(val);
    return renderTextControl(type, {
      value: Object.hasOwn(drafts, key) ? drafts[key] : text,
      "aria-invalid": Boolean(errors[key]),
      onChange: (event) => editValue(key, event.target.value),
      onBlur: () => {
        if (!errors[key]) clearDraft(key);
      },
    });
  };

  // Render value input for editing rows
  const renderEditingValueInput = (row: EditingRow) => {
    const type = Object.hasOwn(schema, row.key)
      ? schema[row.key].type
      : undefined;
    const override =
      Object.hasOwn(schema, row.key) &&
      Object.hasOwn(valueInputs, row.key) &&
      valueInputs[row.key];

    // Selects in JSON mode commit a complete choice. Typeable overrides
    // commit on blur so the row stays mounted while the user types.
    if (override && jsonMode) {
      return override({
        value: row.value,
        onChange: (next) => {
          flushSync(() => handleEditingValueChange(row.id, next));
          saveEditingRowNow(row.id);
        },
      });
    }
    if (override) {
      return (
        <div onBlur={() => saveEditingRowNow(row.id)}>
          {override({
            value: row.value,
            onChange: (next) => handleEditingValueChange(row.id, next),
          })}
        </div>
      );
    }
    if (type === "boolean") {
      return (
        <Checkbox
          checked={row.value === "true"}
          onCheckedChange={(checked) => {
            flushSync(() => {
              handleEditingValueChange(
                row.id,
                checked === true ? "true" : "false",
              );
            });
            saveEditingRowNow(row.id);
          }}
        />
      );
    }

    return renderTextControl(type, {
      placeholder:
        jsonMode && !type
          ? t("components.variablesInput.jsonLiteral")
          : t("components.variablesInput.newValue"),
      value: row.value,
      "aria-invalid": Boolean(editingRowErrors[row.id]),
      onChange: (event) => handleEditingValueChange(row.id, event.target.value),
      onBlur: () => saveEditingRowNow(row.id),
    });
  };

  return (
    <div className="w-full [&>div]:rounded-none [&>div]:bg-transparent">
      <Table ref={ref}>
        <TableHeader>
          <TableRow>
            <TableHead>{t("components.variablesInput.key")}</TableHead>
            <TableHead>{t("components.variablesInput.value")}</TableHead>
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {/* Existing variables - directly editable */}
          {Object.entries(actualValue).map(([key, val]) => (
            <TableRow key={key}>
              <TableCell className="font-medium">
                {key}
                {schema[key]?.title && (
                  <span className="text-xs text-gray-500 ml-1">
                    ({schema[key].title})
                  </span>
                )}
              </TableCell>
              <TableCell>
                {renderValueInput(key, val)}
                {errors[key] && (
                  <p className="text-xs text-destructive">{t(errors[key])}</p>
                )}
              </TableCell>
              <TableCell>
                <Button
                  data-testid="remove-variable"
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    clearDraft(key);
                    handleRemoveVariable(key);
                  }}
                >
                  <Trash className="h-4 w-4" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
          {/* Editing rows */}
          {editingRows.map((row) => {
            const isFocused = focusedRowId === row.id;

            // Filter schema options based on current input
            const filteredOptions = !row.key
              ? schemaKeyOptions
              : schemaKeyOptions.filter((opt) => {
                  const searchLower = row.key.toLowerCase();
                  return (
                    opt.value.toLowerCase().includes(searchLower) ||
                    opt.label.toLowerCase().includes(searchLower)
                  );
                });

            const showSuggestions =
              isFocused &&
              schemaKeyOptions.length > 0 &&
              filteredOptions.length > 0;

            return (
              <TableRow
                key={row.id}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    commitReadyDraftRow(row.id, row.key);
                  }
                }}
              >
                <TableCell>
                  <Input
                    ref={(el) => {
                      inputRefs.current[row.id] = el;
                    }}
                    value={row.key}
                    onChange={(e) =>
                      handleEditingKeyChange(row.id, e.target.value)
                    }
                    onFocus={() => setFocusedRowId(row.id)}
                    onBlur={() => {
                      setFocusedRowId((prev) =>
                        prev === row.id ? null : prev,
                      );
                    }}
                    placeholder={
                      schemaKeyOptions.length > 0
                        ? t("components.variablesInput.selectOrTypeKey")
                        : t("components.variablesInput.newKey")
                    }
                    className="w-full"
                  />
                  {/* Schema key suggestions dropdown - rendered via portal */}
                  {showSuggestions &&
                    dropdownPosition &&
                    focusedRowId === row.id &&
                    createPortal(
                      <div
                        onMouseDown={(e) => e.preventDefault()}
                        style={{
                          position: "fixed",
                          top: `${dropdownPosition.top}px`,
                          left: `${dropdownPosition.left}px`,
                          width: `${dropdownPosition.width}px`,
                          zIndex: 50,
                        }}
                      >
                        <Command className="rounded-lg border shadow-md bg-popover">
                          <CommandList>
                            <CommandEmpty>
                              {t("components.variablesInput.noSchemaKeys")}
                            </CommandEmpty>
                            <CommandGroup className="max-h-[200px] overflow-y-auto">
                              {filteredOptions.map((option) => (
                                <CommandItem
                                  key={option.value}
                                  value={option.value}
                                  onSelect={() => {
                                    flushSync(() => {
                                      handleEditingKeyChange(
                                        row.id,
                                        option.value,
                                      );
                                    });
                                    setFocusedRowId(null);
                                    commitReadyDraftRow(row.id, option.value);
                                  }}
                                  className="cursor-pointer"
                                >
                                  <div className="flex flex-col">
                                    <span className="font-medium">
                                      {option.label}
                                    </span>
                                    {option.label !== option.value && (
                                      <span className="text-xs text-muted-foreground">
                                        {option.value}
                                      </span>
                                    )}
                                  </div>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </div>,
                      document.body,
                    )}
                </TableCell>
                <TableCell>
                  {renderEditingValueInput(row)}
                  {editingRowErrors[row.id] && (
                    <p className="text-xs text-destructive">
                      {t(editingRowErrors[row.id])}
                    </p>
                  )}
                </TableCell>
                <TableCell>
                  <Button
                    data-testid="remove-variable"
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => handleRemoveEditingRow(row.id)}
                  >
                    <Trash className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {/* Bottom + button */}
      <div className="mt-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleAddNewRow}
          className="w-full"
        >
          <Plus className="h-4 w-4 mr-2" />
          {t("components.variablesInput.addVariable")}
        </Button>
      </div>
    </div>
  );
});

VariablesInput.displayName = "VariablesInput";
