import { existsSync } from 'fs';
import { join } from 'path';
import { showSlug } from './shows.service';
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

// All mics whose venue matches a club name (for club detail pages).
// Snapshot-primary (never Neon): club pages are public crawl targets, so a DB
// read here was a per-pageview compute wake. allMics() is already active-only.
export async function getMicsAtClub(clubName: string) {
  return allMics().filter((m) => venueMatchesClub(m.mic_address?.venue, clubName));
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

// DB-free club directory from the committed seed + snapshot mic counts. This is
// the primary read path for the public club directory: the clubs seed is in sync
// with the DB (41/41) and clubs are low-churn, so serving it here keeps club
// pages off Neon. Edits to the clubs table surface after the seed JSON is updated
// and redeployed (there is no runtime clubs read anymore).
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

// Public club directory, served from the committed seed + snapshot mic counts.
// Kept async so the (many) `await getClubs()` call sites don't change.
export async function getClubs(): Promise<ClubListItem[]> {
  return clubsFromSeed();
}
