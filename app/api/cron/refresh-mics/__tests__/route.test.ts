import type { NextRequest } from 'next/server';
import { revalidateTag } from 'next/cache';
import { GET } from '../route';

jest.mock('next/server', () => ({
  NextResponse: {
    json: (body: unknown, init?: { status: number }) => ({
      status: init?.status ?? 200,
      json: async () => body,
    }),
  },
}));
const request = (authorization: string | null = null) =>
  ({ headers: { get: () => authorization } }) as unknown as NextRequest;

jest.mock('next/cache', () => ({ revalidateTag: jest.fn() }));
jest.mock('@/lib/services/mics.service', () => ({ MICS_CACHE_TAG: 'mics' }));

const originalSecret = process.env.CRON_SECRET;
beforeEach(() => jest.clearAllMocks());
afterEach(() => {
  if (originalSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = originalSecret;
});

it('rejects cache invalidation when no cron secret is configured', async () => {
  delete process.env.CRON_SECRET;
  const result = await GET(request());
  expect(result.status).toBe(401);
  expect(revalidateTag).not.toHaveBeenCalled();
});

it('rejects an incorrect bearer token', async () => {
  process.env.CRON_SECRET = 'test-secret';
  const result = await GET(request('Bearer wrong'));
  expect(result.status).toBe(401);
  expect(revalidateTag).not.toHaveBeenCalled();
});

it('invalidates the shared catalogs for an authenticated cron', async () => {
  process.env.CRON_SECRET = 'test-secret';
  const result = await GET(request('Bearer test-secret'));
  expect(result.status).toBe(200);
  expect(revalidateTag).toHaveBeenCalledWith('mics');
});
