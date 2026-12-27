"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readDraft } from "@/lib/writes";
import { requireUser } from "@/features/auth/require-user";
import { parseJobImportCsvFile, CsvInputError } from "./import-csv";
import { JOB_IMPORT_FIELDS, JOB_IMPORT_MAX_ROWS } from "./import-mapping";
import { jobFormFieldNames } from "./job-form-state";
import { validateJobImportPreview, urlProposal } from "./import-validation";
import {
  review,
  confirm,
  digest,
  ReviewError,
  verifySource,
  type ImportPlan,
  type ImportResult,
} from "./job-persistence";
import { JOB_URL_IMPORT_MAX_BATCH_SIZE } from "./bulk-job-url-import";

const field = z.enum(JOB_IMPORT_FIELDS.map((f) => f.field));
const choices = z.record(z.string().regex(/^[1-9]\d{0,7}$/), z.string().max(64))
  .refine((v) => Object.keys(v).length <= JOB_IMPORT_MAX_ROWS)
  .optional();
const csv = z.strictObject({
  kind: z.literal("csv"),
  choices,
  draftToken: z.string().max(100),
  mapping: z.record(field, z.string().max(32)),
  excluded: z.array(z.int().positive()).max(JOB_IMPORT_MAX_ROWS),
  corrections: z.record(z.string().regex(/^\d+$/), z.partialRecord(field, z.string())),
});
const urls = z.strictObject({
  kind: z.enum(["single", "bulk"]),
  choices,
  proof: z.string().max(1024),
  items: z
    .array(
      z.strictObject({
        line: z.int().positive(),
        selected: z.boolean(),
        draft: z.partialRecord(z.enum(jobFormFieldNames), z.string()),
      }),
    )
    .min(1)
    .max(JOB_URL_IMPORT_MAX_BATCH_SIZE),
});

export type ImportRequest = z.infer<typeof csv> | z.infer<typeof urls>;
async function planFor(owner: string, form: FormData): Promise<ImportPlan> {
  const raw = form.get("request");
  if (typeof raw !== "string" || raw.includes("\u0000"))
    throw new ReviewError("Choose a file or preview URLs again.");
  const bytes = Buffer.byteLength(raw);
  if (bytes > 3 * 1024 * 1024)
    throw new ReviewError("Reduce the URL batch or shorten long descriptions.");
  const data = z.union([csv, urls]).safeParse(
    JSON.parse(raw, (key, value) => {
      if (typeof value === "string" && value.includes("\0"))
        throw new ReviewError("Remove null characters before previewing.");
      return value;
    }),
  );
  if (!data.success)
    throw new ReviewError("Invalid review. Check the selected fields and refresh.");
  const { choices: decisions, ...request } = data.data;
  const { kind } = request;
  if (request.kind === "csv") {
    if (!readDraft(request.draftToken, owner, "csv"))
      throw new ReviewError("Account changed. Reload before importing.");
    if (bytes > 1024 * 1024)
      throw new ReviewError(
        "Corrections exceed 1 MiB. Make large edits in the original CSV, then select it again.",
      );
    const file = form.get("file");
    if (!(file instanceof File)) throw new ReviewError("Select your CSV file again.");
    const source = await parseJobImportCsvFile(file);
    if (!source.rows.length) throw new ReviewError("Include at least one data row.");
    if (
      Object.values(request.mapping).some(
        (key) => key !== "" && !source.columns.some((c) => c.key === key),
      )
    )
      throw new ReviewError("Check your column mapping.");
    if (
      Object.entries(request.corrections).some(
        ([line, fields]) =>
          !source.rowNumbers.includes(Number(line)) ||
          Object.keys(fields).some((f) => !request.mapping[f as keyof typeof request.mapping]),
      )
    )
      throw new ReviewError("Review corrections to remapped fields before continuing.");
    const { preview, formErrors } = validateJobImportPreview({
      ...source,
      ...request,
      existingJobs: [],
    });
    if (!preview) throw new ReviewError(formErrors.join(" "));
    const rows = preview.rows.map(({ rowNumber, fieldValues, errors, selected, job }) => ({
      rowNumber,
      fieldValues,
      errors,
      selected,
      job,
    }));
    if (Buffer.byteLength(JSON.stringify(rows.map((row) => row.job))) > 4 * 1024 * 1024)
      throw new ReviewError(
        "Mapped values are too large. Check repeated columns or split the file.",
      );
    return { kind, rows, choices: decisions, request: digest([source.csvText, request]) };
  }
  if (
    !verifySource(
      owner,
      request.kind,
      request.proof,
      request.items.map((i) => i.line),
    )
  )
    throw new ReviewError("Source review unavailable. Preview the posting again.");
  return {
    kind,
    choices: decisions,
    request: digest(request),
    rows: request.items.map((i) => urlProposal(i.line, i.draft, i.selected)),
  };
}

export async function reviewedImport(form: FormData): Promise<ImportResult> {
  const { id } = await requireUser();
  const intent = form.get("intent");
  try {
    const plan = await planFor(id, form);
    if (intent === "preview") return await review(id, plan);
    const token = form.get("token");
    if (
      (intent !== "confirm" && intent !== "lookup") ||
      typeof token !== "string" ||
      token.length > 256
    )
      throw new ReviewError("Refresh the preview before confirming.");
    const result = await confirm(id, plan, token, intent === "lookup");
    if (result.saved && Object.keys(result.saved).length) {
      revalidatePath("/jobs");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    if (error instanceof CsvInputError || error instanceof ReviewError)
      return { error: error.message };
    return intent === "preview"
      ? { error: "Preview failed. Check the source and try again." }
      : {
          error: "The save could not be verified. Check saved rows before continuing.",
          uncertain: true,
        };
  }
}
