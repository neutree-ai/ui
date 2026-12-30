import { Upload } from "lucide-react";
import { type ChangeEvent, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type SshKeyFileButtonProps = {
  reading: boolean;
  onReadingChange: (reading: boolean) => void;
  onLoad: (key: string) => void;
};

/** Reads an SSH private key from a local file; the caller owns the field. */
export function SshKeyFileButton({
  reading,
  onReadingChange,
  onLoad,
}: SshKeyFileButtonProps) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);

  const loadFile = ({ currentTarget }: ChangeEvent<HTMLInputElement>) => {
    const file = currentTarget.files?.[0];
    if (!file) return;
    // Allow selecting the same file again after editing the text.
    currentTarget.value = "";
    onReadingChange(true);
    const reader = new FileReader();
    reader.onloadend = () => {
      onReadingChange(false);
      // Unmounted while reading: the field the key was meant for is gone.
      if (!input.current) return;
      const key = reader.result;
      if (typeof key !== "string" || !key.trim()) {
        toast.error(t("clusters.messages.sshKeyReadFailed"));
        return;
      }
      onLoad(key);
    };
    reader.readAsText(file);
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        aria-label={t("clusters.actions.loadSshKey")}
        onChange={loadFile}
      />
      <Button
        type="button"
        variant="link"
        size="sm"
        className="ml-auto h-auto p-0"
        title={t("clusters.actions.loadSshKey")}
        disabled={reading}
        onClick={() => input.current?.click()}
      >
        <Upload />
        <span className="sm:sr-only xl:not-sr-only">
          {t("clusters.actions.loadSshKey")}
        </span>
      </Button>
    </>
  );
}
