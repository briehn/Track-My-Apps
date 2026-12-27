import { dayKey, parseImportDay } from "@/lib/calendar";
import type { JobImportWarning } from "@/features/jobs/importers/types";

export function postingDeadline(value: string | null | undefined, invalidMessage: string) {
  if (!value) return { deadline: undefined, warning: undefined };

  const deadline = parseImportDay(value);
  if (!deadline) {
    return {
      deadline: undefined,
      warning: {
        code: "INVALID_APPLICATION_DEADLINE",
        message: invalidMessage,
      } satisfies JobImportWarning,
    };
  }
  const source = value.trim();
  if (source.includes("T") || source.includes("t")) {
    return {
      deadline,
      warning: {
        code: "UTC_DEADLINE",
        message: `Posting deadline ${source} → ${dayKey(deadline)}. Check the proposed day before saving.`,
      } satisfies JobImportWarning,
    };
  }
  return { deadline, warning: undefined };
}
