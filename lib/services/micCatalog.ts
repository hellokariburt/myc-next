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
    return serialize(rows) as unknown as MicDetail[];
  },
  ['public-mic-catalog-v1'],
  { revalidate: 86400, tags: [MICS_CACHE_TAG] }
);
