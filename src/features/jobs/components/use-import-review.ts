"use client";
import { useRef, useState } from "react";
import { unstable_rethrow } from "next/navigation";
import { reviewedImport, type ImportRequest } from "../import-actions";
import type { ImportResult } from "../job-persistence";
import { companyTitleKey, normalizeJobUrl } from "../importers/duplicate-detection";

type Proofs = Record<string, string>;
type Intent = "preview" | "confirm" | "lookup";
const progress = {
  preview: "Checking the preview…",
  confirm: "Saving reviewed jobs…",
  lookup: "Checking which jobs were saved…",
};
export type SeparateReview = {
  choices: Proofs;
  offers?: Proofs;
  reviewed: boolean;
  choose: (line: number, create: boolean) => void;
};

export function useImportReview() {
  const [result, setResult] = useState<ImportResult>({});
  const [choices, setChoices] = useState<Proofs>({});
  const [action, setAction] = useState<Intent>();
  const pending = !!action;
  const revision = useRef(0);
  const active = useRef(false);

  function invalidate(reset = false) {
    revision.current++;
    setChoices({});
    setResult((current) => (reset ? {} : { preview: current.preview }));
  }

  function choose(line: number, create: boolean) {
    if (active.current || !result.offers?.[line] || !result.preview) return;
    revision.current++;
    const next = { ...choices };
    if (create) next[line] = result.offers[line];
    else delete next[line];
    // Keep unrelated choices. A new predecessor can also suppress a later
    // URL, which in turn changes the evidence for records after that one.
    const offers = { ...result.offers };
    const urls = new Set<string>();
    const labels = new Set<string>();
    for (const row of result.preview.rows) {
      if (row.rowNumber < line || !row.job || !row.selected) continue;
      const url = normalizeJobUrl(row.job.url);
      const pair = companyTitleKey(row.job);
      if (row.rowNumber !== line) {
        if (!(url && urls.has(url)) && !(pair && labels.has(pair))) continue;
        delete offers[row.rowNumber];
        delete next[row.rowNumber];
      }
      if (url) urls.add(url);
      if (pair) labels.add(pair);
    }
    setChoices(next);
    setResult({ preview: result.preview, offers });
  }

  async function run(
    request: ImportRequest,
    intent: Intent,
    file?: File,
    replacement = false,
  ) {
    if (active.current) return;
    const current = ++revision.current;
    const raw = JSON.stringify(
      !replacement && Object.keys(choices).length ? { ...request, choices } : request,
    );
    const bytes = new TextEncoder().encode(raw).length;
    if (bytes > (file ? 1 : 3) * 1024 * 1024) {
      setChoices({});
      setResult({
        preview: result.preview,
        error: file
          ? "Corrections exceed 1 MiB. Edit the original file and select it again."
          : "Reduce the batch or shorten long descriptions.",
      });
      return;
    }
    active.current = true;
    const call = async (action: Intent): Promise<ImportResult> => {
      setAction(action);
      const form = new FormData();
      if (file) form.set("file", file);
      form.set("request", raw);
      form.set("intent", action);
      if (result.token && action !== "preview") form.set("token", result.token);
      try {
        return await reviewedImport(form);
      } catch (error) {
        unstable_rethrow(error);
        return {
          error:
            action === "preview"
              ? "Upload interrupted or too large. Check your connection or file size and retry."
              : "Could not verify the save. Check saved rows before continuing.",
          uncertain: action !== "preview",
        };
      }
    };
    try {
      let next = await call(intent);
      if (intent === "confirm" && next.uncertain) next = await call("lookup");
      if (current !== revision.current) return;
      if (!next.uncertain && !next.token) setChoices({});
      setResult({
        ...next,
        offers: next.uncertain ? result.offers : next.offers,
        token: next.uncertain ? result.token : next.token,
        preview: next.preview ?? result.preview,
      });
      return next;
    } finally {
      active.current = false;
      setAction(undefined);
    }
  }
  const separate: SeparateReview = { choices, offers: result.offers, reviewed: !!result.token, choose };
  return {
    result, separate, pending, run, invalidate,
    progress: action && progress[action],
    locked: pending || !!result.uncertain,
  };
}
