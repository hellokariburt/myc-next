import { revalidateTag } from 'next/cache';
import {
  getMics,
  getMic,
  getBoroughCounts,
  getMicsResponseCached,
  getMicPinsCached,
} from '../mics.service';
import { MICS_CACHE_TAG } from '../micCatalog';
import prisma from '../../prisma';
import { allMics, snapshotMicById } from '../../data/micsSnapshot';
import { MicDetail } from '../../types/mic';

// Model persistent cache entries and tag invalidation. This verifies that new
// public URLs share a DB read, rather than testing Next's cache implementation.
jest.mock('next/cache', () => {
  const entries = new Map<string, unknown>();
  return {
    unstable_cache: (fn: () => Promise<unknown>, keys: string[]) => async () => {
      const key = JSON.stringify(keys);
      if (entries.has(key)) return entries.get(key);
      const value = await fn();
      entries.set(key, value);
      return value;
    },
    revalidateTag: jest.fn(() => entries.clear()),
  };
});
jest.mock('../../prisma', () => ({
  __esModule: true,
  default: { mics: { findMany: jest.fn() } },
}));
jest.mock('../../data/micsSnapshot', () => ({
  allMics: jest.fn(),
  snapshotMicById: jest.fn(),
}));

const findMany = prisma.mics.findMany as jest.Mock;
const mockAllMics = allMics as jest.MockedFunction<typeof allMics>;
const mockSnapshotMic = snapshotMicById as jest.MockedFunction<typeof snapshotMicById>;

const makeItem = (o: Partial<MicDetail> = {}): MicDetail => ({
  id: 36,
  active: true,
  borough: 'manhattan',
  confirmed: null,
  day: 'sunday',
  name: 'Test Mic',
  start_time: '1970-01-01T14:00:00.000Z',
  end_time: null,
  instagram: null,
  website: null,
  email_address: null,
  venue_type: null,
  stage_time: null,
  other_rules: null,
  mic_address: {
    venue: 'Test Venue',
    street_name: '123 Main St',
    unit_number: 0,
    latitude: '40.7',
    longitude: '-73.9',
    neighborhood: 'SoHo',
  },
  mic_cost: { cost_amount: 'Free' },
  mic_occurrence: null,
  phone_number: null,
  notes: null,
  signup_instructions: { instructions: 'Sign up at the door' },
  host_mics: [],
  ...o,
});
const params = {
  q: '',
  day: [] as string[],
  borough: [] as string[],
  limit: 10,
  offset: 0,
  start_time: '00:00:00',
  cost: 'false',
};

beforeEach(() => {
  revalidateTag(MICS_CACHE_TAG);
  jest.clearAllMocks();
  findMany.mockReset();
  mockAllMics.mockReset();
  mockSnapshotMic.mockReset();
});

afterEach(() => jest.useRealTimers());

it('shares one DB read across search terms, pages, pins, counts and missing IDs', async () => {
  const row = makeItem({ id: 7 });
  findMany.mockResolvedValue([{ ...row, id: BigInt(7), start_time: new Date(row.start_time!) }]);

  const result = await getMicsResponseCached(params);
  expect(result.mics[0]).toMatchObject({ id: 7, start_time: row.start_time });
  await getMicsResponseCached({ ...params, q: 'SoHo' });
  await getMicsResponseCached({ ...params, offset: 10 });
  const pins = await getMicPinsCached({ ...params, offset: 10 });
  expect(pins.mics[0].mic_address).toMatchObject({ latitude: '40.7', longitude: '-73.9' });
  expect(await getBoroughCounts()).toMatchObject({ manhattan: 1, brooklyn: 0 });
  expect(await getMic(BigInt(7))).toMatchObject({ signup_instructions: row.signup_instructions });
  expect(await getMic(BigInt(999999))).toBeNull();
  expect(findMany).toHaveBeenCalledTimes(1);
  expect(mockAllMics).not.toHaveBeenCalled();
});

it('refreshes the shared catalog after an admin/cron tag invalidation', async () => {
  findMany.mockResolvedValue([makeItem({ id: 1 })]);
  expect((await getMics(params)).count).toBe(1);
  findMany.mockResolvedValue([makeItem({ id: 1 }), makeItem({ id: 2 })]);
  expect((await getMics(params)).count).toBe(1);
  revalidateTag(MICS_CACHE_TAG);
  expect((await getMics(params)).count).toBe(2);
  expect(findMany).toHaveBeenCalledTimes(2);
});

it('filters free, borough, day, time and search together before pagination', async () => {
  findMany.mockResolvedValue([
    makeItem({ id: 1, day: 'monday' }),
    makeItem({ id: 2, day: 'monday', mic_cost: { cost_amount: '$5' } }),
    makeItem({ id: 3, day: 'tuesday' }),
    makeItem({ id: 4, day: 'monday', borough: 'brooklyn' }),
    makeItem({ id: 5, day: 'monday', start_time: null }),
    makeItem({ id: 6, day: 'monday', active: false }),
    makeItem({ id: 7, day: 'monday', mic_cost: null }),
  ]);
  const result = await getMics({
    ...params,
    day: ['monday'],
    borough: ['manhattan'],
    cost: 'true',
    q: 'soho',
    start_time: '13:00:00',
    offset: 1,
    limit: 1,
  });
  expect(result.count).toBe(2);
  expect(result.mics.map((m) => m.id)).toEqual([7]);
  expect(result.mics[0]).toHaveProperty('venue_image');
  expect(await getBoroughCounts()).toMatchObject({ manhattan: 5, brooklyn: 1 });
});

it('keeps inactive rows available for detail taken-down handling', async () => {
  findMany.mockResolvedValue([makeItem({ id: 1, active: false })]);
  expect((await getMics(params)).count).toBe(0);
  expect(await getMic(BigInt(1))).toMatchObject({ active: false });
});

it('changes today-first sorting at New York midnight without refetching the DB', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-04T04:59:00Z')); // Thursday in NYC
  findMany.mockResolvedValue([
    makeItem({ id: 1, day: 'thursday' }),
    makeItem({ id: 2, day: 'friday' }),
  ]);
  expect((await getMics(params)).mics.map((m) => m.id)).toEqual([1, 2]);
  jest.setSystemTime(new Date('2026-12-04T05:01:00Z'));
  expect((await getMics(params)).mics.map((m) => m.id)).toEqual([2, 1]);
  expect(findMany).toHaveBeenCalledTimes(1);
});

it('serves snapshot listings, pins, counts and details during an outage, then recovers', async () => {
  findMany.mockRejectedValue(new Error('Database unavailable'));
  mockAllMics.mockReturnValue([makeItem({ id: 1 })]);
  mockSnapshotMic.mockReturnValue(makeItem({ id: 1 }));
  expect((await getMics(params)).count).toBe(1);
  expect((await getMicPinsCached(params)).mics[0].mic_address?.latitude).toBe('40.7');
  expect(await getBoroughCounts()).toMatchObject({ manhattan: 1 });
  expect(await getMic(BigInt(1))).toMatchObject({ id: 1 });
  // Failed reads and fallback rows must not poison the shared cache.
  findMany.mockResolvedValue([makeItem({ id: 2 })]);
  expect((await getMics(params)).mics[0].id).toBe(2);
});
