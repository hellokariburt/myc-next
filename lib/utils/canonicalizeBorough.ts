/**
 * Normalize a raw borough string to the canonical slug the read surface filters
 * and counts on (`ALL_BOROUGHS`: lowercase, hyphenated — e.g. 'staten-island').
 *
 * Historical seed data and the comediq scrape wrote borough values with mixed
 * casing ('Brooklyn') and spaces ('staten island'). The listing filter does an
 * exact `boroughSet.has(mic.borough)` against the canonical slugs, so any row
 * that didn't match was silently dropped from every list, borough page, filter
 * and count — the mic only reachable by its /mics/[id] detail page. Canonicalize
 * at the read projection (toMicListItem), on snapshot build, and on write so a
 * row can never fall out of its borough again.
 *
 * Values that aren't a known NYC borough (e.g. 'jersey-city') are still trimmed
 * and lowercased here, but intentionally stay outside ALL_BOROUGHS — matching
 * the five-borough scope of the directory rather than being forced into it.
 */
export function canonicalizeBorough(borough: string | null): string | null {
  if (borough == null) return borough;
  return borough.trim().toLowerCase().replace(/\s+/g, '-');
}
