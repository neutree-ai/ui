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

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      setValue(v);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => onSearch(v), 300);
    },
    [onSearch],
  );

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
