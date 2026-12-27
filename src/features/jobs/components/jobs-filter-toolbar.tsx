import {
  EMPLOYMENT_TYPES, REMOTE_TYPES, type JobListFilters,
} from "@/features/jobs/list-params";
import { optionLabels } from "@/features/jobs/list-draft";
import { APPLICATION_STATUSES } from "@/features/jobs/status";

const groups = [
  ["statuses", "Status", APPLICATION_STATUSES.filter(value => value !== "ARCHIVED")],
  ["remoteTypes", "Work mode", REMOTE_TYPES],
  ["employmentTypes", "Employment", EMPLOYMENT_TYPES],
] as const;

export function JobsFilterToolbar({ draft, onChange }: {
  draft: JobListFilters;
  onChange: (filters: JobListFilters) => void;
}) {
  return (
    <div className="grid gap-4 rounded-lg border bg-card p-4 min-[731px]:grid-cols-[1.25fr_1fr_1.25fr]">
      {groups.map(([field, label, options]) => {
        const disabled = field === "statuses" && draft.view === "archived";
        const values: string[] = draft[field];
        return (
          <fieldset key={field} disabled={disabled} className="min-w-0">
            <legend className="mb-1 font-bold">{label}</legend>
            {disabled ? (
              <label className="flex min-h-9 items-center gap-2 text-muted-foreground">
                <input type="checkbox" checked readOnly /> Archived
              </label>
            ) : (
              <div className="grid grid-cols-2 gap-x-3 min-[731px]:max-[1000px]:grid-cols-1">
                {options.map(value => (
                  <label key={value} className="flex min-h-9 items-center gap-2 pointer-coarse:min-h-11">
                    <input
                      className="size-4 shrink-0"
                      type="checkbox"
                      name={field}
                      value={value}
                      checked={values.includes(value)}
                      onChange={event => {
                        const checked = event.currentTarget.checked;
                        onChange({
                          ...draft,
                          [field]: checked ? [...values, value] : values.filter(item => item !== value),
                        });
                      }}
                    />
                    {optionLabels[value]}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}
