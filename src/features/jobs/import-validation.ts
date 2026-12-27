import { companyTitleKey, normalizeJobUrl } from "./importers/duplicate-detection";
import { containsLetter, createJobSchema } from "./schemas";
import type { JobFormValues, JobFormFieldErrors } from "./job-form-state";
import { parseImportDay } from "@/lib/calendar";
import {
  JOB_IMPORT_FIELDS,
  type JobImportColumn,
  type JobImportColumnMapping,
  type JobImportField,
} from "@/features/jobs/import-mapping";
import { safeExternalUrlSchema } from "@/lib/url";

const IMPORT_STATUS_MAP: Record<
  string,
  "SAVED" | "APPLIED" | "INTERVIEWING" | "OFFER" | "REJECTED" | "ARCHIVED"
> = {
  saved: "SAVED",
  applied: "APPLIED",
  interviewing: "INTERVIEWING",
  interview: "INTERVIEWING",
  offer: "OFFER",
  offered: "OFFER",
  rejected: "REJECTED",
  rejection: "REJECTED",
  archived: "ARCHIVED",
};

const IMPORT_REMOTE_TYPE_MAP: Record<string, "ONSITE" | "HYBRID" | "REMOTE"> = {
  onsite: "ONSITE",
  "on site": "ONSITE",
  hybrid: "HYBRID",
  remote: "REMOTE",
};

const IMPORT_EMPLOYMENT_TYPE_MAP: Record<
  string,
  "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERNSHIP" | "TEMPORARY"
> = {
  "full time": "FULL_TIME",
  fulltime: "FULL_TIME",
  "part time": "PART_TIME",
  parttime: "PART_TIME",
  contract: "CONTRACT",
  contractor: "CONTRACT",
  internship: "INTERNSHIP",
  intern: "INTERNSHIP",
  temporary: "TEMPORARY",
  temp: "TEMPORARY",
};

export type Candidate = {
  id?: string;
  rowNumber?: number;
  company: string;
  title: string;
  url?: string | null;
  location?: string | null;
  status?: string;
  deadline?: Date | null;
  followUpAt?: Date | null;
};
export type ProposedRow = {
  rowNumber: number;
  selected: boolean;
  fieldValues?: Partial<Record<JobImportField, string>>;
  job?: ImportableJobRecord;
  errors: string[];
  fieldErrors?: JobFormFieldErrors;
};
export type JobImportPreviewRow = ProposedRow & {
  matches: Candidate[];
  matchType: "url" | "labels" | null;
  separate: boolean;
  duplicateReason: string | null;
  outcome: "excluded" | "invalid" | "duplicate" | "valid";
};
export type JobImportPreviewResult = ReturnType<typeof classifyRows>;

export type ImportableJobRecord = {
  company: string;
  deadline?: Date;
  description?: string;
  employmentType?: "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERNSHIP" | "TEMPORARY";
  followUpAt?: Date;
  location?: string;
  remoteType?: "ONSITE" | "HYBRID" | "REMOTE";
  salaryCurrency?: string;
  salaryMax?: number;
  salaryMin?: number;
  source?: string;
  status: "SAVED" | "APPLIED" | "INTERVIEWING" | "OFFER" | "REJECTED" | "ARCHIVED";
  title: string;
  url?: string;
};

function lookup<T>(map: Record<string, T>, value: string) {
  const key = normalizeLabel(value);
  return Object.hasOwn(map, key) ? map[key] : undefined;
}
function normalizeLabel(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeCell(value: string | undefined) {
  return (value ?? "").trim();
}

function parseImportInteger(value: string) {
  const normalizedValue = value.replace(/,/g, "").trim();

  if (!/^\d+$/.test(normalizedValue)) {
    return null;
  }

  return Number(normalizedValue) <= 2147483647 ? Number(normalizedValue) : null;
}

function normalizeMappedFieldValues(row: Record<string, string>, mapping: JobImportColumnMapping) {
  const fieldValues: Partial<Record<JobImportField, string>> = {};

  for (const { field } of JOB_IMPORT_FIELDS) {
    const columnKey = mapping[field];

    if (!columnKey) {
      continue;
    }

    fieldValues[field] = normalizeCell(row[columnKey]);
  }

  return fieldValues;
}

function getRequiredMappingErrors(mapping: JobImportColumnMapping, columns: JobImportColumn[]) {
  const errors: string[] = [];
  const availableColumnKeys = new Set(columns.map((column) => column.key));

  for (const fieldConfig of JOB_IMPORT_FIELDS) {
    const columnKey = mapping[fieldConfig.field];

    if (fieldConfig.required && !columnKey) {
      errors.push(`${fieldConfig.label} must be mapped before previewing the import.`);
    }

    if (columnKey && !availableColumnKeys.has(columnKey)) {
      errors.push(`${fieldConfig.label} is mapped to an invalid column.`);
    }
  }

  return errors;
}

function validateHumanReadableRequiredString(value: string, fieldLabel: string, errors: string[]) {
  if (!value) {
    errors.push(`${fieldLabel} is required.`);
    return;
  }

  if (!containsLetter.test(value)) {
    errors.push(`${fieldLabel} must include at least one letter.`);
  }
}

// Index the owned snapshot once. Only selected, eligible predecessors can
// suppress a later row. Keep both kinds of evidence, with exact URLs first.
// Choices are provisional. Only job-persistence may authorize them after
// checking each signature against the resulting evidence in input order.
export function classifyRows(
  rows: ProposedRow[],
  existing: Candidate[],
  choices: Record<string, string> = {},
) {
  const pairs = new Map<string, Candidate[]>(),
    urls = new Map<string, Candidate[]>();
  function add(map: Map<string, Candidate[]>, key: string | undefined, value: Candidate) {
    if (!key) return;
    const list = map.get(key) ?? [];
    list.push(value);
    map.set(key, list);
  }
  function register(value: Candidate) {
    add(urls, normalizeJobUrl(value.url), value);
    add(pairs, companyTitleKey(value), value);
  }
  existing.forEach(register);
  const result = rows.map((row): JobImportPreviewRow => {
    const job = row.job;
    const exact = job ? (urls.get(normalizeJobUrl(job.url) ?? "") ?? []) : [];
    const related = job ? (pairs.get(companyTitleKey(job) ?? "") ?? []) : [];
    const matches = Array.from(new Set([...exact, ...related]));
    const matchType = exact.length ? "url" : related.length ? "labels" : null;
    const separate = row.selected && matchType === "labels" && !!choices[row.rowNumber];
    const outcome = !job
      ? "invalid"
      : !row.selected
        ? "excluded"
        : matches.length && !separate
          ? "duplicate"
          : "valid";
    if (job && outcome === "valid") {
      const { company, title, url, location, status, deadline, followUpAt } = job;
      register({
        rowNumber: row.rowNumber,
        company,
        title,
        url,
        location,
        status,
        deadline,
        followUpAt,
      });
    }
    const duplicateReason = matches.length
      ? "Matches " +
        (matches[0].id ? "an existing job" : "another import row") +
        " by " +
        (exact.length ? "URL." : "company and title.")
      : null;
    return { ...row, outcome, matches, matchType, separate, duplicateReason };
  });
  return {
    rows: result,
    validRowCount: result.filter((r) => r.outcome === "valid").length,
    invalidRowCount: result.filter((r) => r.outcome === "invalid").length,
    likelyDuplicateCount: result.filter((r) => r.outcome === "duplicate").length,
  };
}

export function urlProposal(
  rowNumber: number,
  draft: JobFormValues,
  selected: boolean,
): ProposedRow {
  const parsed = createJobSchema.safeParse(draft);
  return parsed.success
    ? { rowNumber, selected, job: { ...parsed.data, status: "SAVED" }, errors: [] }
    : {
        rowNumber,
        selected,
        errors: parsed.error.issues.map((i) => i.message),
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
}

export type Corrections = Record<string, Partial<Record<JobImportField, string>>>;
export function validateJobImportPreview(options: {
  existingJobs: Candidate[];
  excluded?: number[];
  corrections?: Corrections;
  rowNumbers?: number[];
  mapping: JobImportColumnMapping;
  rows: Array<Record<string, string>>;
  columns: JobImportColumn[];
}) {
  const mappingErrors = getRequiredMappingErrors(options.mapping, options.columns);

  if (mappingErrors.length > 0) {
    return {
      formErrors: mappingErrors,
      importableJobs: [] as ImportableJobRecord[],
      preview: null as JobImportPreviewResult | null,
    };
  }

  const proposed: ProposedRow[] = [];
  options.rows.forEach((row, index) => {
    const rowNumber = options.rowNumbers?.[index] ?? index + 2;
    const selected = !options.excluded?.includes(rowNumber);
    const fieldValues = normalizeMappedFieldValues(row, options.mapping);
    for (const { field } of JOB_IMPORT_FIELDS) {
      const correction = options.corrections?.[rowNumber]?.[field];
      if (correction !== undefined) fieldValues[field] = correction.trim();
    }
    const errors: string[] = [];

    const company = fieldValues.company ?? "";
    const title = fieldValues.title ?? "";
    validateHumanReadableRequiredString(company, "Company", errors);
    validateHumanReadableRequiredString(title, "Job title", errors);

    let status: ImportableJobRecord["status"] = "SAVED";
    if (fieldValues.status) {
      const normalizedStatus = lookup(IMPORT_STATUS_MAP, fieldValues.status);

      if (!normalizedStatus) {
        errors.push(
          "Status must be one of Saved, Applied, Interviewing, Offer, Rejected, or Archived.",
        );
      } else {
        status = normalizedStatus;
      }
    }

    let remoteType: ImportableJobRecord["remoteType"] | undefined;
    if (fieldValues.remoteType) {
      const normalizedRemoteType = lookup(IMPORT_REMOTE_TYPE_MAP, fieldValues.remoteType);

      if (!normalizedRemoteType) {
        errors.push("Work mode must be Onsite, Hybrid, or Remote.");
      } else {
        remoteType = normalizedRemoteType;
      }
    }

    let employmentType: ImportableJobRecord["employmentType"] | undefined;
    if (fieldValues.employmentType) {
      const normalizedEmploymentType = lookup(
        IMPORT_EMPLOYMENT_TYPE_MAP,
        fieldValues.employmentType,
      );

      if (!normalizedEmploymentType) {
        errors.push(
          "Employment type must be Full-time, Part-time, Contract, Internship, or Temporary.",
        );
      } else {
        employmentType = normalizedEmploymentType;
      }
    }

    let url: string | undefined;
    if (fieldValues.url) {
      const urlResult = safeExternalUrlSchema.safeParse(fieldValues.url);

      if (!urlResult.success) {
        errors.push("Job URL must be a valid http:// or https:// URL.");
      } else {
        url = urlResult.data;
      }
    }

    let salaryMin: number | undefined;
    if (fieldValues.salaryMin) {
      const normalizedSalaryMin = parseImportInteger(fieldValues.salaryMin);

      if (normalizedSalaryMin === null) {
        errors.push("Salary min must be a non-negative whole number.");
      } else {
        salaryMin = normalizedSalaryMin;
      }
    }

    let salaryMax: number | undefined;
    if (fieldValues.salaryMax) {
      const normalizedSalaryMax = parseImportInteger(fieldValues.salaryMax);

      if (normalizedSalaryMax === null) {
        errors.push("Salary max must be a non-negative whole number.");
      } else {
        salaryMax = normalizedSalaryMax;
      }
    }

    if (salaryMin !== undefined && salaryMax !== undefined && salaryMin > salaryMax) {
      errors.push("Salary min must be less than or equal to salary max.");
    }

    let deadline: Date | undefined;
    if (fieldValues.deadline) {
      const normalizedDeadline = parseImportDay(fieldValues.deadline);

      if (!normalizedDeadline) {
        errors.push("Application deadline must use a supported date format.");
      } else {
        deadline = normalizedDeadline;
      }
    }

    let followUpAt: Date | undefined;
    if (fieldValues.followUpDate) {
      const normalizedFollowUpDate = parseImportDay(fieldValues.followUpDate);

      if (!normalizedFollowUpDate) {
        errors.push("Follow-up date must use a supported date format.");
      } else {
        followUpAt = normalizedFollowUpDate;
      }
    }

    if (errors.length > 0) {
      proposed.push({ errors, fieldValues, rowNumber, selected });
      return;
    }

    const importableJob: ImportableJobRecord = {
      company,
      title,
      status,
      ...(fieldValues.location ? { location: fieldValues.location } : {}),
      ...(remoteType ? { remoteType } : {}),
      ...(employmentType ? { employmentType } : {}),
      ...(url ? { url } : {}),
      ...(fieldValues.source ? { source: fieldValues.source } : {}),
      ...(salaryMin !== undefined ? { salaryMin } : {}),
      ...(salaryMax !== undefined ? { salaryMax } : {}),
      ...(deadline ? { deadline } : {}),
      ...(followUpAt ? { followUpAt } : {}),
      ...(fieldValues.description ? { description: fieldValues.description } : {}),
    };

    proposed.push({ errors, fieldValues, job: importableJob, rowNumber, selected });
  });
  const preview = classifyRows(proposed, options.existingJobs);
  return {
    formErrors: [] as string[],
    preview,
    importableJobs: preview.rows.flatMap((row) =>
      row.job && row.outcome === "valid" ? [row.job] : [],
    ),
  };
}
