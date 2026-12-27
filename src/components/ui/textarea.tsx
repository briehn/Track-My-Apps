import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn("folio-field mt-1 min-h-28 resize-y", className)} {...props} />;
}
