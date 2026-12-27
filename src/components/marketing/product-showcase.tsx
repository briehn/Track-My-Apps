"use client";

import Image from "next/image";
import { useState } from "react";

const examples = [
  {
    name: "Check dates", file: "agenda",
    alt: "Juniper’s application closes today. Blair Finch at Harbor is overdue for a follow-up.",
    caption: "Application deadlines, job reminders and contact follow-ups stay separate.",
  },
  {
    name: "Compare jobs", file: "roles",
    alt: "Two Harbor applications have different locations, stages and deadlines.",
    caption: "Compare roles by location, stage and next date, even at the same company.",
  },
  {
    name: "Review notes", file: "notes",
    alt: "Interview notes for Harbor’s Portland role include a question to ask Blair.",
    caption: "Keep the details of each conversation with the right application.",
  },
];

export function ProductShowcase() {
  const [active, setActive] = useState(examples[0]);
  return (
    <figure className="min-w-0 rounded-2xl bg-accent p-3 sm:p-5">
      <div role="group" aria-label="Preview the tracker" className="mb-3 flex items-stretch gap-1 text-sm font-semibold text-muted-foreground">
        {examples.map(example => (
          <button key={example.file} type="button" aria-pressed={active === example}
            onClick={() => setActive(example)}
            className="min-h-10 min-w-0 flex-1 rounded-md px-1 py-1 hover:underline aria-pressed:bg-foreground aria-pressed:text-background sm:flex-initial sm:px-3 pointer-coarse:min-h-11">
            {example.name}
          </button>
        ))}
      </div>
      <div className="grid aspect-[3/2] items-center rounded-lg bg-background shadow-[0_6px_20px_#30263418] max-[520px]:aspect-[345/418]">
        {(["light", "dark"] as const).map(theme => (
          <picture key={theme} className={theme === "light" ? "block dark:hidden" : "hidden dark:block"}>
            <source media="(max-width: 520px)" srcSet={`/folio/${active.file}-phone-${theme}.webp`} />
            <Image unoptimized loading="eager" width={1200} height={800}
              className="h-auto w-full rounded-lg"
              alt={active.alt} src={`/folio/${active.file}-wide-${theme}.webp`} />
          </picture>
        ))}
      </div>
      <figcaption className="mt-3 min-h-10 text-sm text-pretty text-muted-foreground" aria-live="polite">
        {active.caption}
      </figcaption>
    </figure>
  );
}
