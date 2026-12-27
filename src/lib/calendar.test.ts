import { expect, it } from "vitest";
import {
  addDays, calendarSnapshot, dayInZone, formatDay, formatInstant,
  newest, parseDay, parseImportDay, soonest,
} from "@/lib/calendar";

it.each([
  ["UTC", "2027-01-01T00:00:00Z", "2026-12-31", "2027-01-01"],
  ["Pacific/Kiritimati", "2027-01-13T10:00:00Z", "2027-01-13", "2027-01-14"],
  ["America/New_York", "2027-03-14T05:00:00Z", "2027-03-13", "2027-03-14"],
  ["America/New_York", "2027-03-15T04:00:00Z", "2027-03-14", "2027-03-15"],
  ["America/New_York", "2027-11-07T04:00:00Z", "2027-11-06", "2027-11-07"],
  ["America/New_York", "2027-11-08T05:00:00Z", "2027-11-07", "2027-11-08"],
  ["America/New_York", "2028-02-29T05:00:00Z", "2028-02-28", "2028-02-29"],
])("advances by calendar day at midnight in %s on %s", (zone, instant, before, after) => {
  const midnight = new Date(instant);
  expect(dayInZone(new Date(midnight.getTime() - 1000), zone)).toBe(before);
  expect(dayInZone(midnight, zone)).toBe(after);
  expect(addDays(before, 1)).toBe(after);
  expect(midnight.getTime()).toBe(Date.parse(instant));
});

it.each([undefined, "", "No/Such_Place", "+01:00", "UTC\n", "X".repeat(512)])(
  "falls back explicitly for cookie %s",
  (cookie) => {
    expect(calendarSnapshot(new Date("2027-01-14T01:00:00Z"), cookie))
      .toMatchObject({ zone: "UTC", fallback: true, today: "2027-01-14" });
  },
);

it("uses the device zone for instants but UTC components for a legacy day", () => {
  const date = new Date("2027-01-14T00:30:01.203Z");
  expect(formatDay(date)).toBe("Jan 14, 2027");
  expect(formatInstant(date, "America/New_York")).toBe("Jan 13, 2027");
  expect(formatInstant(date, "Pacific/Kiritimati")).toBe("Jan 14, 2027");
  expect(date.toISOString()).toBe("2027-01-14T00:30:01.203Z");
});

it.each(["0000-01-01", "2027-1-2", "2027-03-14T24:00", "2027-02-29T01:45:00+01:00", "2027-01-14T12:60", "2027-01-14T13:12:10+25:00"])(
  "rejects unsupported calendar input %s",
  (bad) => {
    expect(parseDay(bad)).toBeNull();
    expect(parseImportDay(bad)).toBeNull();
  },
);

it("orders jobs and contacts on literal day, newest, then ordinal ID and keeps nulls last", () => {
  function row(id: string, created: number, day?: string) {
    const date = day ? new Date(day) : null;
    return { id, createdAt: new Date(created), deadline: date, followUpAt: date };
  }
  const records = [
    row("B", 2, "2027-01-14T00:00:00Z"), row("Z", 3), row("A", 2, "2027-01-14T23:59:59Z"),
    row("C", 5, "2027-01-14T12:15:00Z"), row("D", 5), row("E", 1, "2027-01-13"),
  ];
  for (const field of ["deadline", "followUpAt"] as const) {
    expect([...records].sort(soonest(field)).map(r => r.id)).toEqual(["E", "C", "A", "B", "D", "Z"]);
  }
  expect(records.sort(newest).map(r => r.id)).toEqual(["C", "D", "Z", "A", "B", "E"]);
});
