import "server-only";

import { aiConfigured } from "./availability";
import type { AiUsageFeature } from "./policy";
import { completeAiUsageReservation, releaseAiUsageReservation, reserveAiUsage } from "./quota";

export type GenerationState = {
  formError?: string;
  exhausted?: boolean;
  refreshRequired?: boolean;
};

export const changedSource = {
  formError: "The saved source changed. Reload and review the latest version before generating again.",
  refreshRequired: true,
};

export const discardedResult = {
  ...changedSource,
  formError: "The saved source changed during generation. This result was discarded and counts toward your limit. Reload to review the latest version.",
};

const unsettled = {
  formError: "We could not verify AI usage. This request may count toward your limit. Wait a minute and reload before retrying.",
  refreshRequired: true,
};

function providerMessage(error: unknown) {
  const code = error instanceof Error && "code" in error ? error.code : null;
  switch (code) {
    case "NOT_CONFIGURED": return "AI assistance is unavailable right now.";
    case "MALFORMED_OUTPUT": return "The OpenAI response could not be validated. Try again.";
    case "TIMEOUT": return "The OpenAI request timed out. Try again.";
    case "RATE_LIMITED": return "OpenAI is limiting requests. Try again in a few minutes.";
    case "QUOTA_EXCEEDED": return "OpenAI provider quota is unavailable. Try again later.";
    default: return "We could not generate this result. Please try again later.";
  }
}

export async function generate<T>(
  userId: string,
  feature: AiUsageFeature,
  limitLabel: string,
  request: () => Promise<T>,
): Promise<GenerationState & ({ value: T } | { formError: string })> {
  if (!aiConfigured()) return { formError: "AI assistance is unavailable right now." };
  const reservation = await reserveAiUsage(userId, feature).catch(() => null);
  if (!reservation) return unsettled;
  if (reservation.status === "rejected") {
    if (reservation.reason === "CONCURRENCY_LIMIT") {
      return { formError: "Another AI request is already processing. Try again shortly." };
    }
    return {
      formError: "You have reached today's " + limitLabel + " limit. Try again after midnight UTC.",
      exhausted: true,
    };
  }

  let value: T;
  try {
    value = await request();
  } catch (error) {
    const released = await releaseAiUsageReservation(reservation.reservationId).catch(() => false);
    return released ? { formError: providerMessage(error) } : unsettled;
  }
  // Never refund validated responses, including after an ambiguous settlement
  // or a failed local save. Neither case should cause an automatic retry.
  const completed = await completeAiUsageReservation(reservation.reservationId).catch(() => false);
  if (!completed) return unsettled;
  return { value, exhausted: reservation.lastSlot };
}
