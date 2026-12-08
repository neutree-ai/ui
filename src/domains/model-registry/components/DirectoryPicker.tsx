import { FolderOpen } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  type PickedDirectory,
  readPickedDirectory,
} from "@/domains/model-registry/lib/model-upload";

/** A button that opens the browser's directory picker. */
export const DirectoryPicker = ({
  onPick,
  children,
  variant = "outline",
  size,
  disabled,
  testId,
}: {
  onPick: (dir: PickedDirectory) => void;
  children: ReactNode;
  variant?: "outline" | "default" | "secondary";
  size?: "sm" | "default";
  disabled?: boolean;
  testId: string;
}) => {
  const input = useRef<HTMLInputElement | null>(null);

  return (
    <>
      <input
        type="file"
        multiple
        hidden
        data-testid={`${testId}-input`}
        // React has no prop for the directory attribute.
        ref={(el) => {
          input.current = el;
          el?.setAttribute("webkitdirectory", "");
        }}
        onChange={(e) => {
          const dir = e.target.files
            ? readPickedDirectory(e.target.files)
            : null;
          // Picking the same directory again must fire change again.
          e.target.value = "";
          if (dir) onPick(dir);
        }}
      />
      <Button
        type="button"
        variant={variant}
        size={size}
        disabled={disabled}
        onClick={() => input.current?.click()}
        data-testid={testId}
      >
        <FolderOpen className="mr-1.5 h-4 w-4" />
        {children}
      </Button>
    </>
  );
};
