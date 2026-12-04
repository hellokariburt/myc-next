import { unstable_cache } from 'next/cache';
import prisma from '../prisma';
import { MicDetail } from '../types/mic';
import { serialize } from '../utils/serialize';

export const MICS_CACHE_TAG = 'mics';

// One cache entry for every public mic read, independent of search, pagination,
// day or ID (including missing IDs). Keep inactive rows for the detail page's
// existing taken-down handling; listing consumers filter them out.
// Approvals and the authenticated daily refresh invalidate this tag.
// Throw DB errors so callers can serve the committed snapshot without caching it.
export const getMicCatalog = unstable_cache(
  async (): Promise<MicDetail[]> => {
    // This body runs ONLY on a cache miss, so each line it logs is one real Neon
    // read — i.e. one compute wake. If `[neon] read-miss mics` fires about once a
    // day the daily cache is holding; if it fires every few minutes the data
    // cache is being evicted early, which is a different problem to chase.
    try {
      const rows = await prisma.mics.findMany({
        orderBy: { id: 'asc' },
        include: {
          mic_address: true,
          mic_cost: true,
          mic_occurrence: true,
          signup_instructions: true,
          host_mics: { include: { mic_host: true } },
        },
      });
      console.log(`[neon] read-miss mics count=${rows.length} at=${new Date().toISOString()}`);
      return serialize(rows) as unknown as MicDetail[];
    } catch (err) {
      // Rethrow so callers still serve the committed snapshot (and don't cache
      // it). Without this log the failure was swallowed silently, leaving
      // read-time outages — exactly the quota lockouts we care about — invisible.
      console.error(`[neon] read-error mics at=${new Date().toISOString()}:`, err);
      throw err;
    }
  },
  ['public-mic-catalog-v1'],
  { revalidate: 86400, tags: [MICS_CACHE_TAG] }
);
