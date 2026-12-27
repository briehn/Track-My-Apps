"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { extractProfileDetails, importResumeText, type ExtractionResult } from "../actions";
import { type ProfileDraft, fieldLabels } from "../draft";
import { hasExtractableResumeText, isResumeTextTooLongForProfileExtraction } from "../schemas";
import { reviewPatch } from "../suggestion-apply";
import { ProfileComparison } from "./profile-comparison";
import { AI_USAGE_POLICY } from "@/features/ai-usage/policy";
import { ResumeUploadPanel } from "./resume-upload-panel";

type ExtractionProps = {
  availability: import("@/features/ai-usage/availability").AiAvailability;
  draftToken: string;
  draft: ProfileDraft;
  savedText: string;
  savedVersion?: string;
  saving: boolean;
  onActive: (active: boolean) => void;
  onExhausted: () => void;
  onApply: (next: ProfileDraft) => void;
};

export function ProfileExtractionPanel({
  availability, draftToken, draft, savedText, savedVersion, saving, onActive, onApply, onExhausted,
}: ExtractionProps) {
  const revision = useRef(0);
  const inFlight = useRef(false);
  const [pending, setPending] = useState<"file" | "saved" | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ExtractionResult>({});
  const [start, setStart] = useState(draft);
  const [includeText, setIncludeText] = useState(true);
  const canExtractSaved = savedVersion && savedText === draft.resumeText &&
    hasExtractableResumeText(savedText) && !isResumeTextTooLongForProfileExtraction(savedText);
  const { fields, collisions, next } = reviewPatch(
    start, draft, result.suggestions, includeText ? result.extractedText : undefined,
  );
  const disabled = !availability.available || availability.extraction || result.refreshRequired || result.exhausted;
  const hasReview = Boolean(result.suggestions || result.extractedText);

  function selectFile(nextFile: File | null) {
    if (disabled) return;
    revision.current++;
    setFile(nextFile);
    setResult({});
    onActive(Boolean(nextFile) || inFlight.current);
  }

  async function run(source: "file" | "saved") {
    if (disabled || inFlight.current || saving) return;
    const request = ++revision.current;
    inFlight.current = true;
    setPending(source);
    setResult({});
    setStart(draft);
    setIncludeText(true);
    onActive(true);

    try {
      let response: ExtractionResult;
      if (source === "file" && file) {
        const data = new FormData();
        data.set("resumeFile", file);
        response = await importResumeText(draftToken, data);
      } else if (source === "saved" && canExtractSaved) {
        response = await extractProfileDetails(draftToken, savedVersion);
      } else return;
      if (response.exhausted) onExhausted();
      if (request === revision.current) setResult(response);
    } catch {
      if (request === revision.current) {
        setResult({ formError: "The request failed or was too large. Check your connection or try a smaller file. An extraction may count toward your limit." });
      }
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  function editResume() {
    const field = document.getElementById("resumeText");
    field?.closest("details")?.setAttribute("open", "");
    field?.focus();
  }

  const explanation = (
    <>
      <p className="max-w-[75ch]">
        Extraction sends 200 to 12,000 readable characters to OpenAI. Check for personal information first.
        Review suggestions before applying them to your draft. Save changes separately.
      </p>
      <p className="folio-meta">
        Files and saved text share {AI_USAGE_POLICY.PROFILE_EXTRACTION.dailyLimit} extractions per day, resetting at midnight UTC.
        Each completed request counts, even without suggestions.
      </p>
    </>
  );

  if (!availability.available) {
    return (
      <section id="resume-tools" aria-labelledby="resume-tools-title" className="space-y-2 text-sm">
        <h2 className="folio-section" id="resume-tools-title">Resume options</h2>
        <p>AI extraction is unavailable. You can still paste your resume or edit any profile field.</p>
        <Button type="button" variant="secondary" disabled={saving} onClick={editResume}>
          {draft.resumeText ? "Edit resume text" : "Add resume text"}
        </Button>
        <details className="space-y-2">
          <summary className="w-fit py-2 font-semibold text-accent-foreground hover:underline">How AI extraction works</summary>
          {explanation}
        </details>
      </section>
    );
  }

  return (
    <section id="resume-tools" aria-labelledby="resume-tools-title" className="space-y-5 rounded-lg bg-card p-4 text-sm sm:p-6">
      <div className="space-y-2">
        <h2 className="folio-section" id="resume-tools-title">Import from a resume</h2>
        {explanation}
      </div>
      {availability.extraction && <p id="extraction-limit" role="status" tabIndex={-1} className="font-semibold">Profile extraction limit reached. Reload after midnight UTC.</p>}
      <div className="grid gap-6 min-[731px]:grid-cols-2">
        <ResumeUploadPanel
          file={file}
          sourceDisabled={Boolean(disabled) || saving}
          onSelect={selectFile}
          onImport={() => run("file")}
          pending={pending === "file"}
          disabled={Boolean(disabled || pending) || saving || hasReview}
        />
        <div className="flex min-w-0 flex-col items-start gap-2">
          <h3 className="font-semibold">Saved resume text</h3>
          <p className="grow text-muted-foreground">
            {savedText !== draft.resumeText
              ? "Save or discard your resume edits to extract from saved text."
              : canExtractSaved ? `${savedText.length.toLocaleString("en-US")} characters available for extraction.`
              : !savedText ? "Paste text into your profile and save it to use this option."
              : "Edit your resume text to 200–12,000 readable characters and save it to use this option."}
          </p>
          {canExtractSaved ? (
            <Button
              type="button" variant="secondary"
              disabled={disabled || Boolean(pending) || saving || hasReview}
              onClick={() => run("saved")}
            >
              {pending === "saved" ? "Extracting…" : "Extract profile details"}
            </Button>
          ) : (
            <Button type="button" variant="secondary" disabled={saving} onClick={editResume}>
              {draft.resumeText ? "Edit resume text" : "Add resume text"}
            </Button>
          )}
        </div>
      </div>
      <p className={pending ? "font-medium" : "sr-only"} role="status">
        {pending ? "Extracting profile suggestions…" : hasReview ? "Your review is ready below." : ""}
      </p>
      {result.formError && <p className="font-medium text-destructive" role="alert">{result.formError}</p>}
      {hasReview && (
        <section className="space-y-4 border-t pt-5">
          <div className="space-y-1">
            <h3 className="folio-section">Review suggested replacements</h3>
            <p>
              Check each change for mistakes. Apply replaces only the fields below in your draft.
              Nothing is saved until you choose Save changes.
            </p>
          </div>
          {result.extractedText && (
            <div>
              <label className="flex min-h-10 items-center gap-2 font-semibold pointer-coarse:min-h-11">
                <input type="checkbox" className="size-4" checked={includeText}
                  onChange={(event) => setIncludeText(event.currentTarget.checked)} />
                Use imported resume source text
              </label>
              {!fields.includes("resumeText") && (
                <details>
                  <summary className="min-h-9 py-2 hover:underline">Imported text preview</summary>
                  <p className="max-h-52 overflow-auto whitespace-pre-wrap">{result.extractedText}</p>
                </details>
              )}
            </div>
          )}
          <ProfileComparison fields={fields} before={draft} after={next} />
          {!fields.length && <p>No draft fields would change.</p>}
          {collisions.length > 0 && (
            <div role="alert" className="space-y-2 rounded-md border-l-4 border-accent-foreground bg-accent p-3">
              <p>You edited {collisions.map((key) => fieldLabels[key]).join(", ")}. Check the replacements again before applying.</p>
              <Button type="button" variant="secondary" onClick={() => setStart(draft)}>
                Reviewed changes
              </Button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button"
              disabled={saving || !fields.length || collisions.length > 0}
              onClick={() => onApply(next)}>
              Apply suggestions
            </Button>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => {
              setResult({});
              onActive(Boolean(file));
              document.getElementById(availability.extraction ? "extraction-limit" : "resumeFile")?.focus();
            }}>
              Close review
            </Button>
          </div>
        </section>
      )}
    </section>
  );
}
