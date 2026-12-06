/**
 * Trigger a fresh production deploy via a Vercel Deploy Hook.
 *
 * Public reads are served from the committed/baked mic snapshot, which is
 * regenerated from Neon at build time (scripts/build-mics-snapshot.mts, wired
 * into `npm run build` on Vercel). So the way a write surfaces to visitors is a
 * rebuild: approving a submission and the daily refresh cron both call this to
 * kick a deploy, which rebuilds the snapshot with the new data.
 *
 * Set VERCEL_DEPLOY_HOOK_URL to a Deploy Hook created in the Vercel project
 * (Settings → Git → Deploy Hooks). When it is unset — local dev, or before the
 * hook is configured — this is a logged no-op, so nothing breaks; the write
 * still lands in Neon and will surface on the next deploy.
 */
export async function triggerSnapshotRebuild(reason: string): Promise<boolean> {
  const url = process.env.VERCEL_DEPLOY_HOOK_URL;
  if (!url) {
    console.log(`[rebuild] skipped (${reason}): VERCEL_DEPLOY_HOOK_URL not set`);
    return false;
  }
  try {
    const res = await fetch(url, { method: 'POST' });
    if (!res.ok) {
      console.error(`[rebuild] deploy hook returned ${res.status} (${reason})`);
      return false;
    }
    console.log(`[rebuild] deploy triggered (${reason})`);
    return true;
  } catch (err) {
    // Never throw into the caller: the write has already committed to Neon, and a
    // failed rebuild trigger must not fail the admin action or the cron.
    console.error(`[rebuild] deploy hook request failed (${reason}):`, err);
    return false;
  }
}
