import { triggerSnapshotRebuild } from '../triggerRebuild';

const originalUrl = process.env.VERCEL_DEPLOY_HOOK_URL;
const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterEach(() => {
  if (originalUrl === undefined) delete process.env.VERCEL_DEPLOY_HOOK_URL;
  else process.env.VERCEL_DEPLOY_HOOK_URL = originalUrl;
});

it('no-ops (no fetch) when the deploy hook URL is unset', async () => {
  delete process.env.VERCEL_DEPLOY_HOOK_URL;
  expect(await triggerSnapshotRebuild('test')).toBe(false);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('POSTs the deploy hook when configured', async () => {
  process.env.VERCEL_DEPLOY_HOOK_URL = 'https://api.vercel.com/hook/abc';
  fetchMock.mockResolvedValue({ ok: true, status: 201 });
  expect(await triggerSnapshotRebuild('test')).toBe(true);
  expect(fetchMock).toHaveBeenCalledWith('https://api.vercel.com/hook/abc', { method: 'POST' });
});

it('returns false without throwing when the hook request fails', async () => {
  process.env.VERCEL_DEPLOY_HOOK_URL = 'https://api.vercel.com/hook/abc';
  fetchMock.mockRejectedValue(new Error('network down'));
  expect(await triggerSnapshotRebuild('test')).toBe(false);
});

it('returns false on a non-2xx response', async () => {
  process.env.VERCEL_DEPLOY_HOOK_URL = 'https://api.vercel.com/hook/abc';
  fetchMock.mockResolvedValue({ ok: false, status: 500 });
  expect(await triggerSnapshotRebuild('test')).toBe(false);
});
