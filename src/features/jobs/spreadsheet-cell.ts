const FORMULA_PREFIX = /^[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠]/u;

/**
 * Preserves export text while preventing spreadsheet applications from treating
 * a user-controlled cell as a formula. The apostrophe is an established
 * spreadsheet text marker and is added only at serialization time.
 */
export function sanitizeSpreadsheetCellText(value: string | null | undefined) {
  if (!value) {
    return "";
  }

  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return "";
  }

  return FORMULA_PREFIX.test(trimmedValue) ? `'${trimmedValue}` : trimmedValue;
}
