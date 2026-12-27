import type { ReactNode } from "react";

export function EmptyState({ title, description, action }: {
  title: string;
  description: string;
  action: ReactNode;
}) {
  return (
    <section className="mx-auto max-w-md py-[12vh]">
      <h1 className="folio-title">{title}</h1>
      <p className="mt-3 text-base leading-[1.5625rem] text-muted-foreground">{description}</p>
      <div className="mt-6 flex flex-wrap items-center gap-3">{action}</div>
    </section>
  );
}
