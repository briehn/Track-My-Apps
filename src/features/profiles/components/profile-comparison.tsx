import { displayField, fieldLabels, type ProfileDraft } from "../draft";
import type { ProfileFormFieldName } from "../schemas";

type ComparisonProps = {
  fields: ProfileFormFieldName[];
  before: ProfileDraft;
  after: ProfileDraft;
  conflict?: boolean;
};

export function ProfileComparison({ fields, before, after, conflict }: ComparisonProps) {
  return (
    <div className="space-y-4 text-sm">
      {fields.map((field) => (
        <div key={field}>
          <p className="mb-1.5 font-semibold">
            {fieldLabels[field]}
            {(field === "skills" || field === "workPreferences") && " (replace entire list)"}
          </p>
          <dl className="grid gap-2 min-[961px]:grid-cols-2">
            {[before, after].map((values, index) => (
              <div key={index} className="min-w-0 rounded-md bg-muted p-3">
                <dt className="folio-meta mb-1">
                  {index === 0
                    ? (conflict ? "Saved" : "Current draft")
                    : (conflict ? "Your draft" : "Proposed")}
                </dt>
                <dd dir="auto" className="max-h-44 overflow-auto whitespace-pre-wrap">{displayField(field, values)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}
