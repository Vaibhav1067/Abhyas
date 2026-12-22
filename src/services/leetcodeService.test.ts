import fixture from './__fixtures__/leetcode-user.json';
import { parseLeetcodeResponse, syncLeetcode } from './leetcodeService';

describe('parseLeetcodeResponse', () => {
  it('reads counts by difficulty and de-duplicates recent problems', () => {
    expect(parseLeetcodeResponse(fixture)).toEqual({
      total: 152,
      easy: 70,
      medium: 71,
      hard: 11,
      recent: [
        { title: 'Two Sum', slug: 'two-sum', at: 1766120000_000 },
        { title: 'Number of Islands', slug: 'number-of-islands', at: 1766110000_000 },
      ],
    });
  });

  it('says notFound for an unknown user', () => {
    expect(
      parseLeetcodeResponse({ data: { matchedUser: null, recentAcSubmissionList: null } }),
    ).toBe('notFound');
  });

  it('returns null when the shape changed', () => {
    expect(parseLeetcodeResponse({ errors: [{ message: 'nope' }] })).toBeNull();
    expect(parseLeetcodeResponse('<html>')).toBeNull();
  });

  it('sums the difficulties when "All" is missing and tolerates no recent list', () => {
    const json = {
      data: {
        matchedUser: {
          submitStatsGlobal: {
            acSubmissionNum: [
              { difficulty: 'Easy', count: 1 },
              { difficulty: 'Medium', count: 2 },
            ],
          },
        },
      },
    };
    expect(parseLeetcodeResponse(json)).toMatchObject({ total: 3, hard: 0, recent: [] });
  });
});

describe('syncLeetcode (no network: a fake fetch)', () => {
  const respond = (body: unknown, ok = true) =>
    (async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

  it('ok with stats', async () => {
    const r = await syncLeetcode('someone', respond(fixture));
    expect(r.ok && r.stats.total).toBe(152);
  });

  it('offline when the request itself fails', async () => {
    const failing = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(await syncLeetcode('someone', failing)).toEqual({ ok: false, reason: 'offline' });
  });

  it('changed for a server error or a body that is not JSON', async () => {
    expect(await syncLeetcode('x', respond({}, false))).toEqual({ ok: false, reason: 'changed' });
    const notJson = (async () => ({
      ok: true,
      json: async () => {
        throw new SyntaxError('bad');
      },
    })) as unknown as typeof fetch;
    expect(await syncLeetcode('x', notJson)).toEqual({ ok: false, reason: 'changed' });
  });

  it('notFound for an unknown user', async () => {
    const r = await syncLeetcode('nobody', respond({ data: { matchedUser: null } }));
    expect(r).toEqual({ ok: false, reason: 'notFound' });
  });
});
