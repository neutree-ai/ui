import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** A labelled text input for a model name or version, with its error. */
export const ImportField = ({
  id,
  label,
  value,
  placeholder,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  /** The translated error, or null when the field is valid or not yet shown. */
  error: string | null;
  onChange: (value: string) => void;
}) => (
  <div className="space-y-1">
    <Label htmlFor={id}>{label}</Label>
    <Input
      id={id}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={!!error}
      data-testid={id}
    />
    {error ? <p className="text-xs text-destructive">{error}</p> : null}
  </div>
);
