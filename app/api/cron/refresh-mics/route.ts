import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { MICS_CACHE_TAG } from '@/lib/services/mics.service';

/**
 * Daily cache refresh, triggered by a Vercel Cron (see vercel.json).
 *
 * The public mics listing is cached (unstable_cache, 1h TTL) and only the admin
 * "approve submission" action busts it — so a direct DB write (scripts, backlog
 * replay) otherwise goes live only as organic cache misses trickle in. This
 * re-pulls the listing from Neon once a day so the site never drifts far from
 * the DB, and the cached snapshot users see while Neon is briefly down stays
 * reasonably fresh.
 *
 * Protected by CRON_SECRET: Vercel sends `Authorization: Bearer <CRON_SECRET>`
 * when the env var is set. If it isn't set, the route still works (the only
 * effect is a cache refresh), but set CRON_SECRET to keep it private.
 */
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  revalidateTag(MICS_CACHE_TAG);
  return NextResponse.json({
    revalidated: true,
    tag: MICS_CACHE_TAG,
    at: new Date().toISOString(),
  });
}
