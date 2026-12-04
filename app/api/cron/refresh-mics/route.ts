import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { MICS_CACHE_TAG } from '@/lib/services/mics.service';

/**
 * Invalidate the shared public catalogs once daily for direct DB edits.
 * Admin approvals also invalidate MICS_CACHE_TAG immediately.
 * Only an authenticated cron may invalidate caches: a public refresh endpoint
 * would let callers continually force database reads and defeat scale-to-zero.
 */
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  revalidateTag(MICS_CACHE_TAG);
  // Confirms the daily scheduled invalidation actually fired. The next public
  // read after this is the expected once-a-day catalog/clubs wake.
  console.log(
    `[neon] cron refresh-mics invalidated ${MICS_CACHE_TAG} at=${new Date().toISOString()}`
  );
  return NextResponse.json({
    revalidated: true,
    tag: MICS_CACHE_TAG,
    at: new Date().toISOString(),
  });
}
