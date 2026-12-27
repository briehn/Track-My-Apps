"use client";

import { Button } from "@/components/ui/button";
import { MAX_RESUME_UPLOAD_BYTES } from "../schemas";

type ResumeUploadPanelProps = {
  onSelect: (file: File | null) => void;
  onImport: () => void;
  pending: boolean;
  disabled: boolean;
  sourceDisabled: boolean;
  file: File | null;
};

export function ResumeUploadPanel({
  file, onSelect, onImport, disabled, sourceDisabled, pending,
}: ResumeUploadPanelProps) {
  const sizeError = file && file.size > MAX_RESUME_UPLOAD_BYTES
    ? "Choose a file of 3 MiB or less, or paste resume text manually."
    : file?.size === 0 ? "This file is empty. Choose another file." : null;
  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <label htmlFor="resumeFile" className="font-semibold">Resume file</label>
      <p className="grow text-muted-foreground" id="resume-file-info">TXT, DOCX or PDF up to 3 MiB. The file is never stored.</p>
      <input
        id="resumeFile"
        disabled={sourceDisabled}
        type="file"
        accept=".txt,.docx,.pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf"
        onChange={(event) => onSelect(event.currentTarget.files?.[0] ?? null)}
        aria-invalid={Boolean(sizeError)}
        aria-describedby={sizeError ? "resume-file-error" : "resume-file-info"}
        className="folio-field cursor-pointer p-1 file:mr-2 file:rounded-md file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-foreground hover:file:underline disabled:cursor-not-allowed"
      />
      {file && (
        <p className="folio-meta max-w-full">
          Selected <bdi>{file.name}</bdi> · {Math.ceil(file.size / 1024).toLocaleString("en-US")} KiB
        </p>
      )}
      {sizeError && <p id="resume-file-error" role="alert" className="text-destructive">{sizeError}</p>}
      <Button
        type="button"
        variant="secondary"
        disabled={disabled || !file || Boolean(sizeError)}
        onClick={onImport}
      >
        {pending ? "Importing resume…" : "Import resume"}
      </Button>
    </div>
  );
}
