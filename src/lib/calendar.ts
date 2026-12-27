// Database day columns store a Gregorian date at UTC midnight. Legacy values may
// have a time. Always read their UTC day, never their device-local date.
export function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function midnight(date: Date) {
  const result = new Date(date);
  result.setUTCHours(0, 0, 0, 0);
  return result;
}

export function parseDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return null;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && dayKey(date) === value ? date : null;
}

export function parseImportDay(input: string) {
  const value = input.trim();
  if (value.length > 64) return null;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (us) return parseDay(`${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`);
  if (/^\d{4}\/\d{2}\/\d{2}$/.test(value)) return parseDay(value.replaceAll("/", "-"));

  const timestamp = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?$/i.exec(value);
  if (!timestamp) return parseDay(value);
  const written = parseDay(timestamp[1]);
  // Validate the original components before applying an explicit offset.
  // A timestamp with no zone is a written day, not an instant on this host.
  if (!written || !timestamp[2]) return written;
  const instant = new Date(value);
  return Number.isFinite(instant.getTime()) ? parseDay(dayKey(instant)) : null;
}

const dayOptions = { month: "short", day: "numeric", year: "numeric" } as const;
const dayFormatter = new Intl.DateTimeFormat("en-US", { ...dayOptions, timeZone: "UTC" });

export function formatDay(date: Date) {
  return dayFormatter.format(date);
}

export function instantFormatter(zone: string, includeTime = false) {
  return new Intl.DateTimeFormat("en-US", {
    ...dayOptions,
    timeZone: zone,
    ...(includeTime ? { hour: "numeric", minute: "2-digit" } : {}),
  });
}

export function formatInstant(date: Date, zone: string, includeTime = false) {
  return instantFormatter(zone, includeTime).format(date);
}

export function validZone(value: unknown): string | null {
  if (typeof value !== "string" || !/^[A-Za-z][A-Za-z0-9_+./-]{0,79}$/.test(value)) {
    return null;
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return value;
  } catch {
    return null;
  }
}

export function zoneDayReader(zone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, calendar: "gregory", numberingSystem: "latn",
    year: "numeric", month: "2-digit", day: "2-digit",
  });
  return (instant: Date) => {
    const parts = formatter.formatToParts(instant);
    const part = (name: string) => parts.find(({ type }) => type === name)!.value;
    return `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`;
  };
}

export function dayInZone(now: Date, zone: string) {
  return zoneDayReader(zone)(now);
}

export function calendarSnapshot(now: Date, cookie?: string) {
  const detected = validZone(cookie);
  const zone = detected ?? "UTC";
  return { now, zone, fallback: !detected, today: dayInZone(now, zone) };
}

export function addDays(day: string, days: number) {
  const date = parseDay(day);
  if (!date) throw new RangeError("Invalid calendar day.");
  date.setUTCDate(date.getUTCDate() + days);
  return dayKey(date);
}

export function ordinal(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

type Created = { id: string; createdAt: Date };

export function newest(a: Created, b: Created) {
  return b.createdAt.getTime() - a.createdAt.getTime() || ordinal(a.id, b.id);
}

// Jobs, exports and contacts are unpaginated. Use literal days, nulls last,
// without letting a legacy timestamp break a same-day tie.
export function soonest<K extends "deadline" | "followUpAt">(key: K) {
  type Row = Created & Record<K, Date | null>;
  return (a: Row, b: Row) => {
    const left = a[key];
    const right = b[key];
    if (left && right) return ordinal(dayKey(left), dayKey(right)) || newest(a, b);
    if (left || right) return left ? -1 : 1;
    return newest(a, b);
  };
}
