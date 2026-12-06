import { existsSync } from 'fs';
import { join } from 'path';
import { MicQueryParams, ALL_BOROUGHS, ALL_DAYS } from '../types/api';
import { clubArtDirectory, venueMatchesClub } from './clubs.service';
import { nameSlug } from '../utils/nameSlug';
import { isFreeCost } from '../utils/isFree';
import { allMics, snapshotMicById } from '../data/micsSnapshot';
import { MicListItem, MicListResponse } from '../types/mic';
import { buildMicSlug, buildMicPath, type MicUrlSource } from '../utils/micUrl';
import { MAP_PIN_CAP } from '../constants/pagination';

export { MICS_CACHE_TAG } from './micCatalog';

// venue -> image lookup: club directory art first, then venue's own art
// (public/venue-art/<venue-slug>.<ext>); cached per lambda instance
let clubArtCache: { name: string; image: string }[] | null = null;
const venueArtCache = new Map<string, string | null>();

async function venueImageFor(venue: string | null | undefined): Promise<string | null> {
  if (!venue) return null;
  if (!clubArtCache) {
    clubArtCache = clubArtDirectory();
  }
  const hit = clubArtCache.find((c) => venueMatchesClub(venue, c.name));
  if (hit) return hit.image;

  const key = nameSlug(venue);
  if (venueArtCache.has(key)) return venueArtCache.get(key)!;
  let found: string | null = null;
  for (const ext of ['jpg', 'jpeg', 'png', 'webp']) {
    if (existsSync(join(process.cwd(), 'public', 'venue-art', `${key}.${ext}`))) {
      found = `/venue-art/${key}.${ext}`;
      break;
    }
  }
  venueArtCache.set(key, found);
  return found;
}

const DAY_INDEX: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

// "today" in the city the mics are in, not the server's timezone. Exported
// because the Tonight pill has to agree with the today-first sort — a client
// computing this from the browser clock would disagree outside ET.
function nycDayName(): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    timeZone: 'America/New_York',
  })
    .format(new Date())
    .toLowerCase();
}

function nycDayIndex(): number {
  return DAY_INDEX[nycDayName()] ?? 0;
}

/**
 * Total mics per borough, ignoring the active filters. Used to weight the
 * borough chips and to hide boroughs with no inventory at all (Staten Island
 * currently has none). Deliberately unfiltered: these read as "how big is this
 * borough's scene", not "how many match your current query".
 */
// Seed every borough at 0 first: a borough with no mics needs to read as
// "zero mics" (chip hidden) rather than "counts unavailable" (empty object).
const seededBoroughCounts = (): Record<string, number> =>
  Object.fromEntries(ALL_BOROUGHS.map((b) => [b, 0]));

async function getBoroughCounts(): Promise<Record<string, number>> {
  // Served from the in-memory snapshot, never Neon: borough chips render on every
  // listing view, so a DB read here was a per-pageview compute wake. The snapshot
  // is rebuilt at deploy time (scripts/build-mics-snapshot.mts).
  const mics = allMics();
  const counts = seededBoroughCounts();
  for (const m of mics) {
    if (m.active && m.borough) counts[m.borough] = (counts[m.borough] ?? 0) + 1;
  }
  return counts;
}

// "1970-01-01T14:00:00.000Z" -> "14:00:00" for HH:MM:SS string comparison.
function timeOfDay(startTime: string | null): string | null {
  return startTime ? startTime.slice(11, 19) : null;
}

// Filter after reading the shared catalog. New search terms, pages and crawler
// URLs must never create new database cache keys. Sort at request time so the
// today-first order rolls over at midnight in New York even with a warm cache.
function filteredSortedMics(params: MicQueryParams, mics: MicListItem[]): MicListItem[] {
  const boroughSet = new Set(params.borough.length === 0 ? ALL_BOROUGHS : params.borough);
  const daySet = new Set(params.day.length === 0 ? ALL_DAYS : params.day);
  const q = params.q ? params.q.toLowerCase() : '';
  // start_time '00:00:00' means "no lower bound"; nulls are excluded once a
  // bound is set, matching the old Prisma `gte`.
  const timeFilter = params.start_time !== '00:00:00' ? params.start_time : null;

  const filtered = mics.filter((m) => {
    if (!m.active) return false;
    if (!m.day || !daySet.has(m.day)) return false;
    if (!m.borough || !boroughSet.has(m.borough)) return false;
    if (timeFilter) {
      const t = timeOfDay(m.start_time);
      if (!t || t < timeFilter) return false;
    }
    // Mirror isFreeCost: empty/absent cost counts as free, case-insensitive
    // leading "free" — same predicate the Free badge uses.
    if (params.cost === 'true' && !isFreeCost(m.mic_cost?.cost_amount)) return false;
    if (q) {
      const haystack = [m.name, m.mic_address?.venue, m.mic_address?.neighborhood]
        .filter((s): s is string => Boolean(s))
        .map((s) => s.toLowerCase());
      if (!haystack.some((s) => s.includes(q))) return false;
    }
    return true;
  });

  // Order by relevance for a comic looking for stage time: today's mics first
  // (time ascending), then the rest of the week.
  const today = nycDayIndex();
  filtered.sort((a, b) => {
    const da = ((DAY_INDEX[a.day || ''] ?? 7) - today + 7) % 7;
    const db = ((DAY_INDEX[b.day || ''] ?? 7) - today + 7) % 7;
    if (da !== db) return da - db;
    const ta = timeOfDay(a.start_time) ?? '';
    const tb = timeOfDay(b.start_time) ?? '';
    if (ta !== tb) return ta < tb ? -1 : 1;
    return a.id - b.id;
  });

  return filtered;
}

async function publicMics(): Promise<MicListItem[]> {
  // Snapshot-primary: the public listing/search surface reads the in-memory
  // snapshot, never Neon. Crawlers walk every borough/day/search permutation, so
  // a DB read on this path kept the compute awake a large fraction of the day
  // (see neon-compute-hours diagnosis). allMics() already returns the MicListItem
  // shape the components consume, and is refreshed at deploy time.
  return allMics();
}

const getMics = async (params: MicQueryParams) => {
  const filtered = filteredSortedMics(params, await publicMics());
  const page = filtered.slice(params.offset, params.offset + params.limit);
  const mics = await Promise.all(
    page.map(async (m) => ({
      ...m,
      venue_image: await venueImageFor(m.mic_address?.venue),
    }))
  );
  return { mics, count: filtered.length };
};

export async function getMicsResponseCached(params: MicQueryParams): Promise<MicListResponse> {
  const { mics, count } = await getMics(params);
  return { totalMics: count, offset: params.offset, limit: params.limit, mics };
}

export async function getMicPinsCached(params: MicQueryParams): Promise<MicListResponse> {
  const filtered = filteredSortedMics(params, await publicMics());
  return {
    totalMics: filtered.length,
    offset: 0,
    limit: MAP_PIN_CAP,
    mics: filtered.slice(0, MAP_PIN_CAP),
  };
}

export const getBoroughCountsCached = getBoroughCounts;

const getMic = async (id: bigint) => {
  // Snapshot-primary: read the single mic from the in-memory snapshot, never
  // Neon. Detail pages are the dominant crawl target, and getMic is called 2–3×
  // per render (generateMetadata, the page body, and the OG image), so a DB read
  // here was the biggest single compute-wake source. A miss (including stale
  // comediq 900k IDs that no longer exist) returns null without touching Neon;
  // the caller then runs resolveLegacyMicPath (also snapshot-backed) to 301 to
  // the live URL. The snapshot includes inactive rows, so the detail page's
  // taken-down handling still works.
  const mic = snapshotMicById(id);
  if (!mic) return null;
  return { ...mic, venue_image: await venueImageFor(mic.mic_address?.venue) };
};

// Every current mic reduced to the fields buildMicSlug needs, for legacy-URL
// recovery. Served from the in-memory snapshot, NOT Neon: this runs on every
// 404, and Google holds a large backlog of stale old-ID /mics URLs that now
// 404 (see resolveLegacyMicPath), so a Neon query here was waking the compute
// on every crawler miss — a dominant driver of CU-hours. The snapshot carries
// exactly the fields buildMicSlug needs and is refreshed on each deploy, which
// is plenty for slug matching. Kept async so callers (and the DB-recovery shape
// below) don't change.
const listMicUrlSources = async (): Promise<MicUrlSource[]> => {
  return allMics().filter((m) => m.id);
};

/**
 * Legacy-URL recovery for /mics/[id]. The mic table was reseeded and IDs shifted
 * into a new range, so URLs Google indexed under the old IDs now 404 even though
 * the same mic still exists under a new ID. The path slug
 * (`{id}-{name-venue-neighborhood-borough-day}`) is regenerable from any current
 * mic, so we strip the dead ID and match the slug against live mics.
 *
 * Returns the canonical path to 301 to, or null if nothing confidently matches
 * (caller should then notFound()).
 *
 * Exact-slug match only for now — it fires solely when a current mic produces the
 * identical slug, which means it IS the same mic under a new ID. A fuzzy
 * token-overlap fallback for slugs that drifted (renamed venue, tweaked title) is
 * intentionally deferred until the GSC "Not found (404)" export confirms how many
 * URLs need it and what they look like. See scripts/analyze-404s (TODO).
 */
export async function resolveLegacyMicPath(segment: string): Promise<string | null> {
  const slug = segment.replace(/^\d+-?/, '');
  if (!slug) return null; // bare old id with no slug — unrecoverable

  const candidates = await listMicUrlSources();
  const exact = candidates.find((m) => buildMicSlug(m) === slug);
  if (exact) {
    const path = buildMicPath(exact);
    // Guard against redirecting a URL to itself (would loop): only a genuinely
    // different id should ever reach here, but belt-and-suspenders.
    return path === `/mics/${segment}` ? null : path;
  }

  // TODO(B, gated on GSC export): fuzzy token-overlap match for drifted slugs.
  return null;
}

export { getMics, getMic, venueImageFor, getBoroughCounts, nycDayName };
