import { useState } from "react";
import { FileUp } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CsvInputError, parseJobImportCsvFile } from "../import-csv";
import type { JobImportColumn } from "../import-mapping";

export function JobImportUploadForm({
  upload,
  disabled,
  beforeRead,
  selected,
  complete,
}: {
  beforeRead: () => boolean;
  disabled: boolean;
  selected?: File;
  complete: boolean;
  upload: (file: File, columns: JobImportColumn[]) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className={selected ? "min-w-0" : "space-y-4 rounded-lg bg-card p-5"}>
      {!selected && (
        <div className="space-y-2">
          <h2 className="folio-section">CSV file</h2>
          <p id="csv-help" className="max-w-[60ch]">
            Use a UTF-8 CSV with a header row and columns for company and job title.
            Match columns and correct entries before saving.
          </p>
          <p className="folio-meta">Up to 2 MiB and 500 jobs per file</p>
        </div>
      )}
      <label className={cn(buttonVariants({
        variant: selected ? "secondary" : "default",
        className: "relative cursor-pointer has-[:disabled]:cursor-not-allowed has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
      }))}>
        <FileUp aria-hidden="true" />
        {complete ? "Import another file" : selected ? "Replace file" : "Choose CSV file"}
        <input
          id="csv-file"
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          type="file"
          name="file"
          aria-invalid={!!error}
          aria-describedby={error ? "csv-error" : selected ? undefined : "csv-help"}
          disabled={busy || disabled}
          accept=".csv,text/csv"
          onChange={async (event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file || !beforeRead()) return;
            setBusy(true);
            setError("");
            try {
              const parsed = await parseJobImportCsvFile(file);
              if (!parsed.rows.length) throw new CsvInputError("Include at least one data row.");
              upload(file, parsed.columns);
            } catch (e) {
              setError(
                e instanceof CsvInputError
                  ? e.message
                  : "Could not read the file. Choose a UTF-8 CSV and try again.",
              );
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {busy && <p role="status">Reading CSV…</p>}
      {error && <p id="csv-error" className="text-destructive" role="alert">{error}</p>}
    </div>
  );
}
