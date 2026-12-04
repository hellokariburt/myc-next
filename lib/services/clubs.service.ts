import { existsSync } from 'fs';
import { join } from 'path';
import { unstable_cache } from 'next/cache';
import { getMicCatalog, MICS_CACHE_TAG } from './micCatalog';
import { showSlug } from './shows.service';
import prisma from '../prisma';
import clubsSeed from '../../prisma/clubs-seed-data.json';
import { allMics } from '../data/micsSnapshot';

// Optional imagery harvested from each club's own website.
// <name-slug>.<ext> = photo/banner (cover rendering); <name-slug>.logo.<ext> =
// logo fallback (contained rendering on a tinted band) used until a photo exists.
function findClubArt(name: string): string | null {
  const key = showSlug(name);
  for (const ext of ['jpg', 'jpeg', 'png', 'webp']) {
    if (existsSync(join(process.cwd(), 'public', 'club-art', `${key}.${ext}`))) {
      return `/club-art/${key}.${ext}`;
    }
  }
  for (const ext of ['png', 'webp', 'jpg']) {
    if (existsSync(join(process.cwd(), 'public', 'club-art', `${key}.logo.${ext}`))) {
      return `/club-art/${key}.logo.${ext}`;
    }
  }
  return null;
}

export type ClubListItem = {
  id: string;
  name: string;
  address: string | null;
  zipcode: string | null;
  borough: string | null;
  neighborhood: string | null;
  website: string | null;
  instagram: string | null;
  description: string | null;
  latitude: string | null;
  longitude: string | null;
  image: string | null;
  micCount: number;
  showCount: number;
};

export function clubSlug(name: string): string {
  return showSlug(name);
}

const squash = (s: string | null | undefined) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// venue-name match: club "The Stand" ~ mic venue "The Stand NYC", etc.
export function venueMatchesClub(venue: string | null | undefined, clubName: string): boolean {
  const v = squash(venue);
  const c = squash(clubName.replace(/\((williamsburg|east village)\)/i, ''));
  if (!v || v.length < 5 || !c) return false;
  return v.includes(c) || c.includes(v);
}

// All mics whose venue matches a club name (for club detail pages)
export async function getMicsAtClub(clubName: string) {
  try {
    const mics = await getMicCatalog();
    return mics.filter((m) => m.active && venueMatchesClub(m.mic_address?.venue, clubName));
  } catch {
    // DB unavailable — match against the snapshot instead.
    return allMics().filter((m) => venueMatchesClub(m.mic_address?.venue, clubName));
  }
}

interface SeedClub {
  name: string;
  address: string | null;
  zipcode: string | null;
  borough: string | null;
  neighborhood: string | null;
  website: string | null;
  instagram: string | null;
  description: string | null;
  latitude: string | null;
  longitude: string | null;
  confirmed: string | null;
}

// DB-free club directory from the committed seed + snapshot mic counts — the
// getClubs fallback while Neon is locked.
function clubsFromSeed(): ClubListItem[] {
  const mics = allMics();
  return (clubsSeed as SeedClub[])
    .filter((c) => !(c.confirmed || '').toLowerCase().startsWith('stale'))
    .map((c) => ({
      id: clubSlug(c.name),
      name: c.name,
      address: c.address ?? null,
      zipcode: c.zipcode ?? null,
      borough: c.borough ?? null,
      neighborhood: c.neighborhood ?? null,
      website: c.website ?? null,
      instagram: c.instagram ?? null,
      description: c.description ?? null,
      latitude: c.latitude ?? null,
      longitude: c.longitude ?? null,
      image: findClubArt(c.name),
      micCount: mics.filter((m) => venueMatchesClub(m.mic_address?.venue, c.name)).length,
      showCount: 0,
    }));
}

/**
 * DB-free club→art directory used by venueImageFor while the mic read path runs
 * off the snapshot. Reads the committed clubs seed rather than the DB; club art
 * is cosmetic (venue fallback imagery), so the seed list is close enough for the
 * bridge window. Returns only clubs that actually have art on disk.
 */
export function clubArtDirectory(): { name: string; image: string }[] {
  return (clubsSeed as { name: string }[])
    .map((c) => ({ name: c.name, image: findClubArt(c.name) }))
    .filter((c): c is { name: string; image: string } => Boolean(c.image));
}

const getClubRows = unstable_cache(
  async () => {
    // Runs only on a cache miss — one real Neon read per line logged here, same
    // as getMicCatalog. Shares the MICS_CACHE_TAG, so it is invalidated in step
    // with the mic catalog.
    try {
      const rows = await prisma.clubs.findMany({
        where: { NOT: { confirmed: { startsWith: 'Stale' } } },
        orderBy: [{ borough: 'asc' }, { name: 'asc' }],
      });
      console.log(`[neon] read-miss clubs count=${rows.length} at=${new Date().toISOString()}`);
      // Prisma IDs are BigInts; cached values must be JSON-safe.
      return rows.map((c) => ({ ...c, id: String(c.id) }));
    } catch (err) {
      // Rethrow so getClubs() falls back to the committed seed (clubsFromSeed).
      console.error(`[neon] read-error clubs at=${new Date().toISOString()}:`, err);
      throw err;
    }
  },
  ['public-clubs-v1'],
  { revalidate: 86400, tags: [MICS_CACHE_TAG] }
);

export async function getClubs(): Promise<ClubListItem[]> {
  let rows: Awaited<ReturnType<typeof getClubRows>>;
  let mics: Awaited<ReturnType<typeof getMicCatalog>>;
  try {
    [rows, mics] = await Promise.all([getClubRows(), getMicCatalog()]);
  } catch {
    return clubsFromSeed();
  }
  const countsFor = (name: string) => ({
    micCount: mics.filter((m) => m.active && venueMatchesClub(m.mic_address?.venue, name)).length,
    showCount: 0, // shows section dormant
  });

  return rows.map((c) => ({
    ...countsFor(c.name),
    id: String(c.id),
    name: c.name,
    address: c.address,
    zipcode: c.zipcode,
    borough: c.borough,
    neighborhood: c.neighborhood,
    website: c.website,
    instagram: c.instagram,
    description: c.description,
    latitude: c.latitude,
    longitude: c.longitude,
    image: findClubArt(c.name),
  }));
}
