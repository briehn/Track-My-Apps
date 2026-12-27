import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import { signature, matchesSignature, withOwner } from "@/lib/writes";
import {
  classifyRows,
  type ProposedRow,
  type JobImportPreviewResult,
  type JobImportPreviewRow,
} from "./import-validation";

type Kind = "csv" | "single" | "bulk";
export type ImportPlan = {
  kind: Kind;
  request: string;
  rows: ProposedRow[];
  choices?: Record<string, string>;
};
type Tx = Prisma.TransactionClient;
type Saved = Record<string, string>;
export type ImportResult = {
  error?: string;
  preview?: JobImportPreviewResult;
  token?: string;
  offers?: Record<string, string>;
  saved?: Saved;
  uncertain?: boolean;
};
const changed =
  "The reviewed jobs or matches changed. Compare the new preview and refresh before saving.";
const expired = "Review expired. Refresh the preview before saving.";
export class ReviewError extends Error {}

export function digest(value: unknown) {
  const json = JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
  return createHash("sha256").update(json).digest("hex");
}

// Bind each editable URL batch to the actual adapter result, including failures.
// Only successful source lines may participate in a reviewed save.
export function sourceProof(
  owner: string,
  kind: "single" | "bulk",
  result: unknown,
  lines: number[],
) {
  const payload = [kind, digest(result), ...lines].join(".");
  return payload + "." + signature("source-v1", owner, payload);
}

export function verifySource(
  owner: string,
  kind: "single" | "bulk",
  proof: string,
  lines: number[],
) {
  const parts = proof.split(".");
  const mac = parts.pop() ?? "";
  const allowed = parts.slice(2).map(Number);
  return (
    parts[0] === kind &&
    matchesSignature(mac, "source-v1", owner, parts.join(".")) &&
    lines.every((line, i) => allowed.includes(line) && (!i || line > lines[i - 1]))
  );
}

function candidates(tx: Tx, userId: string) {
  return tx.job.findMany({
    where: { userId },
    orderBy: { id: "asc" },
    select: {
      id: true,
      company: true,
      title: true,
      status: true,
      location: true,
      deadline: true,
      followUpAt: true,
      url: true,
    },
  });
}

function boundEvidence(preview: JobImportPreviewResult) {
  const sizes = new Map<object, number>();
  let bytes = 0;
  for (const row of preview.rows)
    for (const match of row.matches) {
      const size = sizes.get(match) ?? Buffer.byteLength(JSON.stringify(match));
      sizes.set(match, size);
      bytes += size;
      if (bytes > 4 * 1024 * 1024)
        throw new ReviewError(
          "Too many large matches to review together. Split the import into smaller batches.",
        );
    }
  return preview;
}
const reviewDuration = 30 * 60000;

// The source digest excludes decisions, allowing each choice to survive a
// refresh only if its own incoming record and every match still agree. The
// final confirmation binds the whole set of decisions, including omissions.
function requestKey(plan: ImportPlan) {
  return plan.choices ? digest([plan.request, plan.choices]) : plan.request;
}

export async function review(owner: string, plan: ImportPlan): Promise<ImportResult> {
  const existing = await candidates(prisma, owner);
  const preview = boundEvidence(classifyRows(plan.rows, existing, plan.choices));
  const expires = String(Date.now() + reviewDuration);
  const offers: Record<string, string> = {};
  const unverified = new Set(Object.keys(plan.choices ?? {}));
  for (const row of preview.rows) {
    if (!row.selected || row.matchType !== "labels") continue;
    const key = String(row.rowNumber);
    const binding = [
      "separate-v1", owner, plan.kind, plan.request, key, digest([row.job, row.matches]),
    ];
    offers[key] = expires + "." + signature(...binding, expires);
    const choice = plan.choices?.[key];
    if (!choice) continue;
    const [until, mac, ...extra] = choice.split(".");
    if (!extra.length && mac && Number(until) > Date.now() && matchesSignature(mac, ...binding, until))
      unverified.delete(key);
  }
  if (unverified.size)
    return {
      error: "Matches changed or a choice expired. Separate choices cleared. Refresh and compare again.",
      preview: boundEvidence(classifyRows(plan.rows, existing)),
    };
  const payload = [
    randomUUID(),
    expires,
    digest(preview),
    preview.validRowCount,
  ].join(".");
  const token = payload + "." + signature("review-v2", owner, plan.kind, requestKey(plan), payload);
  return { preview, token, offers };
}

function verify(owner: string, plan: ImportPlan, token: string, lookup: boolean) {
  const [operationId, expires, fingerprint, count, mac, ...extra] = token.split(".");
  const payload = [operationId, expires, fingerprint, count].join(".");
  const request = requestKey(plan);
  const binding = [owner, plan.kind, request, payload];
  // Allow reconciliation of earlier receipts, never a legacy confirmation.
  const legacyLookup = lookup && !plan.choices && matchesSignature(mac ?? "", "review-v1", ...binding);
  if (
    !mac ||
    extra.length ||
    (!legacyLookup && !matchesSignature(mac, "review-v2", ...binding))
  )
    throw new ReviewError("Review unavailable or changed. Refresh the preview.");
  return {
    operationId,
    expires: Number(expires),
    fingerprint,
    count: Number(count),
    requestDigest: digest([request, payload]),
  };
}

const outcome = z.record(z.string().regex(/^\d+$/), z.string().uuid());

async function prune(tx: Tx, owner: string) {
  // Cooperative maintenance, never reads source or returns any account data.
  await tx.$executeRaw`DELETE FROM "ImportReceipt" WHERE ctid IN (
 SELECT ctid FROM "ImportReceipt" WHERE "userId"=${owner} AND "expiresAt" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
 ORDER BY "expiresAt" LIMIT 100 FOR UPDATE SKIP LOCKED)`;
}

export async function confirm(
  owner: string,
  plan: ImportPlan,
  token: string,
  lookup = false,
): Promise<ImportResult> {
  const { operationId, requestDigest, expires, fingerprint, count } = verify(owner, plan, token, lookup);
  const bulk = plan.kind === "bulk";
  const where = { userId: owner, operationId };

  async function receipts(tx: Tx) {
    const records = await tx.importReceipt.findMany({
      where: { ...where, expiresAt: { gt: new Date() } },
    });
    const saved: Saved = {};
    for (const r of records) {
      if (r.requestDigest !== requestDigest)
        throw new ReviewError("Review mismatch. Refresh the preview.");
      Object.assign(saved, outcome.parse(r.outcome));
    }
    return saved;
  }

  if (lookup)
    return withOwner(owner, async (tx) => {
      const saved = await receipts(tx);
      return {
        saved,
        error:
          Object.keys(saved).length === count
            ? undefined
            : "Some saves are unconfirmed and may still be in progress. Check Jobs and refresh before retrying unresolved rows.",
      };
    });

  // Always reconcile first. Treat committed siblings as the original source
  // lines, never as new external matches against themselves.
  async function step(reviewedRow?: JobImportPreviewRow): Promise<ImportResult> {
    const line = reviewedRow?.rowNumber;
    return withOwner(owner, async (tx) => {
      const saved = await receipts(tx);
      const committed = Object.values(saved);
      if (committed.length && committed.length === count) return { saved };
      if (line !== undefined && saved[line]) return { saved };
      if (Date.now() >= expires) return { error: expired, saved };
      const owned = await candidates(tx, owner);
      const unchanged = new Set<string>();
      for (const row of plan.rows) {
        const id = saved[row.rowNumber];
        if (!id || !row.job) continue;
        const actual = owned.find((j) => j.id === id);
        const {
          company,
          title,
          status,
          url = null,
          location = null,
          deadline = null,
          followUpAt = null,
        } = row.job;
        if (
          actual &&
          digest(actual) ===
            digest({ id, company, title, status, url, location, deadline, followUpAt })
        )
          unchanged.add(id);
      }
      const external = owned.filter((job) => !unchanged.has(job.id));
      const preview = boundEvidence(classifyRows(plan.rows, external, plan.choices));
      // Preflight binds the entire selection before any write. Once bulk
      // starts, only independent siblings may proceed after a conflict.
      if (!reviewedRow && (unchanged.size !== committed.length || digest(preview) !== fingerprint))
        return { saved, error: changed, preview: boundEvidence(classifyRows(plan.rows, owned)) };
      if (reviewedRow) {
        const current = preview.rows.find((r) => r.rowNumber === line);
        if (!current || digest(current) !== digest(reviewedRow))
          return { saved, error: changed };
        if (current.matches.some((m) => m.rowNumber && !unchanged.has(saved[m.rowNumber])))
          return { saved, error: "An earlier matching line could not be verified." };
      }
      const eligible = preview.rows.filter((row) => row.outcome === "valid");
      if (!eligible.length)
        return { saved, error: "No eligible rows. Correct or select a job first." };
      if (bulk && line === undefined) return { preview, saved };
      const ids: Saved = {};
      const data = eligible.flatMap(({ job, rowNumber }) => {
        if (!job || (bulk && line !== rowNumber)) return [];
        const id = randomUUID();
        ids[rowNumber] = id;
        return [{ ...job, id, userId: owner }];
      });
      if (!data.length || Date.now() >= expires) return { saved, error: expired };
      const inserted = await tx.job.createMany({ data });
      if (inserted.count !== data.length) throw new Error("Import count mismatch");
      await tx.importReceipt.create({
        data: {
          ...where,
          rowKey: line?.toString() ?? "all",
          requestDigest,
          outcome: ids,
          expiresAt: new Date(Date.now() + 86400000),
        },
      });
      await prune(tx, owner);
      return { saved: { ...saved, ...ids } };
    });
  }
  let result = await step();
  if (!bulk || !result.preview || result.error) return result;
  const failed: number[] = [];
  for (const row of result.preview.rows) {
    if (row.outcome !== "valid" || result.saved?.[row.rowNumber]) continue;
    try {
      result = await step(row);
      if (result.error === expired) return result;
      if (result.error) failed.push(row.rowNumber);
    } catch {
      // Transaction failure can mean reply loss. Never issue another insert for
      // this line. Independent eligible lines can still proceed.
      failed.push(row.rowNumber);
    }
  }
  const saved = await withOwner(owner, receipts);
  const unresolved = failed.filter((line) => !saved[line]);
  return {
    saved,
    error: unresolved.length
      ? "Could not save line(s) " + unresolved.join(", ") + ". Review the remaining jobs and retry."
      : undefined,
  };
}
