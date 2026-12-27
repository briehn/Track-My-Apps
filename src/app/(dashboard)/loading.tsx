export default function Loading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <p className="folio-section" role="status">Loading your workspace…</p>
      <div aria-hidden className="h-24 rounded-lg bg-muted" />
      <div aria-hidden className="h-64 rounded-lg border bg-card" />
    </div>
  );
}
