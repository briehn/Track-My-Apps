import { z } from "zod";
import { dayKey, parseDay } from "@/lib/calendar";

function blank(value: unknown) {
  return typeof value === "string" && !value.trim();
}

export function optionalField<T extends z.ZodType>(schema: T) {
  return z.preprocess((value) => blank(value) ? undefined : value, schema.optional());
}

export function clearable<T extends z.ZodType>(schema: T) {
  return z.preprocess((value) => blank(value) ? null : value, schema.nullable().optional());
}

export const optionalDay = optionalField(z.preprocess(
  (value) => typeof value === "string" ? parseDay(value.trim()) ?? value : value,
  z.date("Enter a valid date."),
));

export function changedDay(value: Date | null | undefined, stored: Date | null) {
  return value && stored && dayKey(value) === dayKey(stored) ? undefined : value;
}

export const expectedVersion = z.iso.datetime({ precision: 3 }).transform((value) => new Date(value));

/** Read only present controls. Absent keys must not be converted to null by get(). */
export function formFields(form: FormData, schema: z.ZodObject) {
  return Object.fromEntries(Object.keys(schema.shape)
    .filter((key) => form.has(key))
    .map((key) => [key, form.get(key)]));
}
