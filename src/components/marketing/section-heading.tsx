export function SectionHeading({ label, title }: { label: string; title: string }) {
  return (
    <div>
      <p className="mb-3 text-[0.8125rem] font-bold tracking-wider text-accent-foreground uppercase">{label}</p>
      <h2 className="folio-identity max-w-[18ch] text-balance">{title}</h2>
    </div>
  );
}
