import "server-only";

import { requireUser } from "@/features/auth/require-user";
import { prisma } from "@/server/db/prisma";

export function aiConfigured() {
  return Boolean(process.env.OPENAI_API_KEY?.trim() && process.env.OPENAI_MODEL?.trim());
}

export async function getAiAvailability() {
  const user = await requireUser();
  const day = new Date();
  day.setUTCHours(0, 0, 0, 0);
  const unavailable = { available: false, analysis: false, guidance: false, extraction: false };
  if (!aiConfigured()) return unavailable;
  try {
    // An in-flight request might be refunded or expire. Only completed
    // requests can exhaust a group for the rest of the UTC day.
    const rows = await prisma.aiUsageDaily.findMany({
      where: { userId: user.id, day, remaining: 0, inFlight: 0 },
      select: { quota: true },
    });
    const exhausted = rows.map(row => row.quota);
    return {
      available: true,
      analysis: exhausted.includes("JOB_ANALYSIS"),
      guidance: exhausted.includes("CAREER_GUIDANCE"),
      extraction: exhausted.includes("PROFILE_EXTRACTION"),
    };
  } catch {
    return unavailable;
  }
}

export type AiAvailability = Awaited<ReturnType<typeof getAiAvailability>>;
