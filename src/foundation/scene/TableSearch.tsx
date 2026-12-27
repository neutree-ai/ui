import type { CrudFilter } from "@refinedev/core";
import { Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/foundation/lib/i18n";

interface TableSearchProps {
  /** Called with the text, debounced; the table turns it into its filter. */
  onSearch: (search: string) => void;
}

export function TableSearch({ onSearch }: TableSearchProps) {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();
  // The timer calls the latest onSearch: the one of the render where the user
  // typed would apply the filters of that render.
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setValue(v);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => onSearchRef.current(v), 300);
  }, []);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  return (
    <div className="relative">
      <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        placeholder={t("table.searchPlaceholder")}
        value={value}
        onChange={handleChange}
        className="h-8 w-[200px] pl-8"
        data-testid="table-search"
      />
    </div>
  );
}

/**
 * The filter for a search. Several fields go into one PostgREST `or`, whose
 * syntax reserves `,()"`; those characters become `_`, which ilike matches
 * with any single character.
 */
export const searchFilter = (
  field: string | readonly string[],
  search: string,
): CrudFilter => {
  if (typeof field === "string")
    return { field, operator: "contains", value: search || undefined };
  const term = search.replace(/[,()"]/g, "_");
  return {
    key: "search",
    operator: "or",
    value: term
      ? field.map((name) => ({
          field: name,
          operator: "contains",
          value: term,
        }))
      : [],
  };
};
