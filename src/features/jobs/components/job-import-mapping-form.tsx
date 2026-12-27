import {
  JOB_IMPORT_FIELDS,
  type JobImportColumn,
  type JobImportField,
  type JobImportColumnMapping,
} from "../import-mapping";

export function JobImportMappingForm({
  columns,
  mapping,
  change,
}: {
  columns: JobImportColumn[];
  mapping: JobImportColumnMapping;
  change: (field: JobImportField, key: string) => void;
}) {
  const used = new Set(Object.values(mapping));
  const ignored = columns.filter(({ key }) => !used.has(key));
  const main = (field: JobImportField) =>
    ["company", "title", "deadline", "followUpDate"].includes(field);
  const other = JOB_IMPORT_FIELDS.filter(({ field }) => !main(field));
  function renderField({ field, label, required }: (typeof JOB_IMPORT_FIELDS)[number]) {
    const missing = required && !mapping[field];
    return (
      <label className="block min-w-0 text-sm font-semibold" key={field}>
        {field === "followUpDate" ? "Job reminder" : field === "deadline" ? "Deadline" : label}
        {required && <span className="folio-meta"> (required)</span>}
        <select
          className="folio-field mt-1 font-medium"
          name={"mapping:" + field}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? field + "-mapping-error" : undefined}
          value={mapping[field] ?? ""}
          onChange={(e) => change(field, e.currentTarget.value)}
        >
          <option value="">Ignore</option>
          {columns.map(({ key, label }, i) => (
            <option value={key} key={key}>
              {i + 1} · {label}
            </option>
          ))}
        </select>
        {missing && (
          <span className="text-destructive" id={field + "-mapping-error"}>
            Choose a column to preview these jobs.
          </span>
        )}
      </label>
    );
  }
  return (
    <fieldset className="min-w-0">
      <legend className="folio-section mb-3">Column mapping</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3">
        {JOB_IMPORT_FIELDS.filter(({ field }) => main(field)).map(renderField)}
      </div>
      <details className="mt-2">
        <summary>More fields ({other.filter(({ field }) => mapping[field]).length} mapped)</summary>
        <div className="grid gap-3 py-2">
          {other.map(renderField)}
        </div>
      </details>
      {!!ignored.length && (
        <details>
          <summary>Unused columns ({ignored.length})</summary>
          <ul className="folio-meta space-y-1 pb-2">
            {columns.map(({ key, label }, i) =>
              !used.has(key) && <li key={key}>{i + 1} · <bdi>{label}</bdi></li>,
            )}
          </ul>
        </details>
      )}
    </fieldset>
  );
}
