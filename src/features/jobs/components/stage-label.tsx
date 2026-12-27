import {
  Archive, Bookmark, CircleDashed, CircleDot, CircleX, Star, type LucideIcon,
} from "lucide-react";

import { statusLabels, type ApplicationStatus } from "@/features/jobs/status";
import { cn } from "@/lib/utils";

export const stageStyles = {
  SAVED: [Bookmark, "text-muted-foreground"],
  APPLIED: [CircleDot, "text-reminder"],
  INTERVIEWING: [CircleDashed, "text-contact"],
  OFFER: [Star, "text-success"],
  REJECTED: [CircleX, "text-muted-foreground"],
  ARCHIVED: [Archive, "text-muted-foreground"],
} satisfies Record<ApplicationStatus, [LucideIcon, string]>;

export function StageLabel({ status, className }: {
  status: ApplicationStatus;
  className?: string;
}) {
  const [Icon, tone] = stageStyles[status];
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 text-sm leading-[1.125rem] font-[630]", tone, className)}>
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span>{statusLabels[status]}</span>
    </span>
  );
}
