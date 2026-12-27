import "server-only";

import { createHash } from "node:crypto";

export function normalizeDescription(description: string) {
  return description
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function descriptionHash(description: string) {
  return "v1:" + createHash("sha256").update(normalizeDescription(description)).digest("hex");
}

export type AnalysisFreshness = "current" | "stale" | "unknown";

export function analysisFreshness(
  description: string | null,
  source: string | null,
): AnalysisFreshness {
  if (!source || !/^v1:[0-9a-f]{64}$/.test(source)) return "unknown";
  return description && descriptionHash(description) === source ? "current" : "stale";
}
