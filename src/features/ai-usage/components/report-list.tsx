"use client";

import { useState } from "react";

type ReportListProps = {
  items: string[];
  title: string;
  limit?: number;
  numbered?: boolean;
};

export function ReportList({ items, title, limit = 8, numbered }: ReportListProps) {
  const [expanded, setExpanded] = useState(false);
  if (!items.length) return <p className="text-sm text-muted-foreground">{title} · None identified</p>;

  const List = numbered ? "ol" : "ul";
  return (
    <section className="space-y-1">
      <h4 className="font-semibold">{title}</h4>
      <List className={numbered ? "list-decimal space-y-1 pl-5" : "list-disc space-y-1 pl-5"}>
        {(expanded ? items : items.slice(0, limit)).map((item) => (
          <li key={item}><bdi>{item}</bdi></li>
        ))}
      </List>
      {items.length > limit && (
        <button type="button" className="min-h-9 text-sm font-semibold text-accent-foreground underline underline-offset-4 hover:text-foreground pointer-coarse:min-h-11"
          aria-expanded={expanded} onClick={() => setExpanded((previous) => !previous)}>
          {expanded ? "Show fewer items" : `Show ${items.length - limit} more items`}
          <span className="sr-only"> for {title}</span>
        </button>
      )}
    </section>
  );
}

export function ReportWarnings({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null;
  return (
    <div className="rounded-md border-l-4 border-deadline bg-muted px-4 py-3 text-sm">
      <ReportList title="Evidence limits" items={warnings} />
    </div>
  );
}
