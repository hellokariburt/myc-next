import { NextRequest, NextResponse } from 'next/server';
import { triggerSnapshotRebuild } from '@/lib/services/triggerRebuild';

/**
 * Daily snapshot refresh. Public pages read the baked mic snapshot (regenerated
 * from Neon at build time), so out-of-band DB edits — anything not made through
 * an admin action that already triggers a rebuild — need a deploy to surface.
 * This cron kicks one daily deploy so the snapshot never drifts more than a day
 * behind the DB.
 *
 * Only an authenticated cron may trigger it: an open endpoint would let callers
 * spam deploys. No-op until VERCEL_DEPLOY_HOOK_URL is set (see triggerRebuild).
 */
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const triggered = await triggerSnapshotRebuild('daily-cron');
  return NextResponse.json({ triggered, at: new Date().toISOString() });
}
