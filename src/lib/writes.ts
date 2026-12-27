import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/prisma";

type Transaction = Prisma.TransactionClient;

// All writers that can change import evidence acquire this lock first.
export function withOwner<T>(userId: string, work: (tx: Transaction) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    if (rows.length !== 1) throw new Error("Account unavailable");
    return work(tx);
  });
}

export async function lockJob(tx: Transaction, userId: string, jobId: string) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM "Job" WHERE id = ${jobId} AND "userId" = ${userId} FOR UPDATE`;
  return rows.length === 1;
}

export function nextVersion(expected: Date) {
  return new Date(Math.max(Date.now(), expected.getTime() + 1));
}

export function signature(...parts: string[]) {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("Signing unavailable");
  return createHmac("sha256", secret).update(JSON.stringify(parts)).digest("base64url");
}

export function matchesSignature(actual: string, ...parts: string[]) {
  const expected = Buffer.from(signature(...parts));
  const received = Buffer.from(actual);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

type Kind = "job" | "note" | "contact" | "profile" | "csv" | "bulk";

export function issueDraft(userId: string, kind: Kind, jobId = "") {
  const id = randomUUID();
  return id + "." + signature("draft-v1", userId, kind, jobId, id);
}

export function readDraft(token: unknown, userId: string, kind: Kind, jobId = "") {
  if (typeof token !== "string" || !/^[\da-f-]{36}\.[\w-]{43}$/.test(token)) return null;
  const [id, mac] = token.split(".");
  return matchesSignature(mac, "draft-v1", userId, kind, jobId, id) ? id : null;
}
