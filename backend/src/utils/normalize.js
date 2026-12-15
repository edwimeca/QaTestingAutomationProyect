/**
 * Normalizes user input for case-insensitive searches.
 * Only strings are accepted so accidental objects/arrays never match a booking.
 */
export function normalizeLookup(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/** Trims text and returns an empty string for non-string values. */
export function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : '';
}
