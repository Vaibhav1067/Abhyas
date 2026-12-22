/**
 * Optional LeetCode sync: public solved counts and recent accepted problems from LeetCode's public
 * GraphQL endpoint. Everything LeetCode-specific lives here so it is easy to fix or remove. The
 * result only fills counts and suggests problems to log; it never touches the user's own logs.
 */
import { z } from 'zod';

const ENDPOINT = 'https://leetcode.com/graphql';
const TIMEOUT_MS = 10_000;
const RECENT_LIMIT = 20;

const QUERY = `query abhyasSync($username: String!, $limit: Int!) {
  matchedUser(username: $username) {
    submitStatsGlobal { acSubmissionNum { difficulty count } }
  }
  recentAcSubmissionList(username: $username, limit: $limit) { title titleSlug timestamp }
}`;

export type LeetcodeStats = {
  total: number;
  easy: number;
  medium: number;
  hard: number;
  recent: { title: string; slug: string; at: number }[];
};

export type SyncResult =
  | { ok: true; stats: LeetcodeStats }
  /** offline: no connection, so the UI just hides · notFound: no such user · changed: anything else */
  | { ok: false; reason: 'offline' | 'notFound' | 'changed' };

const count = z.number().int().min(0);
const responseSchema = z.object({
  data: z.object({
    matchedUser: z
      .object({
        submitStatsGlobal: z.object({
          acSubmissionNum: z.array(z.object({ difficulty: z.string(), count })),
        }),
      })
      .nullable(),
    recentAcSubmissionList: z
      .array(
        z.object({
          title: z.string(),
          titleSlug: z.string(),
          // LeetCode sends epoch seconds as a string
          timestamp: z.union([z.string(), z.number()]),
        }),
      )
      .nullable()
      .optional(),
  }),
});

/** Reads a GraphQL response body; 'notFound' for an unknown user, null if the shape changed. */
export function parseLeetcodeResponse(json: unknown): LeetcodeStats | 'notFound' | null {
  const r = responseSchema.safeParse(json);
  if (!r.success) return null;
  const user = r.data.data.matchedUser;
  if (!user) return 'notFound';
  const by = new Map(
    user.submitStatsGlobal.acSubmissionNum.map((a) => [a.difficulty.toLowerCase(), a.count]),
  );
  const easy = by.get('easy') ?? 0;
  const medium = by.get('medium') ?? 0;
  const hard = by.get('hard') ?? 0;
  const seen = new Set<string>();
  const recent = (r.data.data.recentAcSubmissionList ?? []).flatMap((s) => {
    const at = Number(s.timestamp) * 1000;
    // the list repeats a problem for every accepted submission: keep its latest only
    if (seen.has(s.titleSlug) || !Number.isFinite(at)) return [];
    seen.add(s.titleSlug);
    return [{ title: s.title, slug: s.titleSlug, at }];
  });
  return { total: by.get('all') ?? easy + medium + hard, easy, medium, hard, recent };
}

/** Fetches a user's public stats. Never throws. */
export async function syncLeetcode(
  username: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SyncResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Referer: 'https://leetcode.com' },
      body: JSON.stringify({
        query: QUERY,
        variables: { username: username.trim(), limit: RECENT_LIMIT },
      }),
      signal: controller.signal,
    });
  } catch {
    clearTimeout(timer);
    return { ok: false, reason: 'offline' };
  }
  try {
    if (!res.ok) return { ok: false, reason: 'changed' };
    const parsed = parseLeetcodeResponse(await res.json());
    if (parsed === 'notFound') return { ok: false, reason: 'notFound' };
    return parsed ? { ok: true, stats: parsed } : { ok: false, reason: 'changed' };
  } catch {
    return { ok: false, reason: 'changed' };
  } finally {
    clearTimeout(timer);
  }
}
