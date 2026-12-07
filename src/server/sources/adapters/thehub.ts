import type { FetchContext, RawPosting, SearchQuery, SourceAdapter } from '../adapter';

/**
 * The Hub (thehub.io), a board for jobs at Nordic startups. Its web client reads a public JSON API:
 * `/api/v2/jobs` lists jobs by search term and country, 15 to a page, and `/api/jobs/single/<id>` holds one
 * job with its full text. The list holds no job text, so the adapter is teaser-only and the enrich task
 * fetches the text of each job.
 *
 * The region picks the country when it names a Nordic country or one of its large cities. Without a match,
 * the API lists only remote jobs.
 */

const ORIGIN = 'https://thehub.io';
const MAX_PAGES = 5;
const HEADERS = { Accept: 'application/json' };

/** Free-text region -> The Hub country code. */
const COUNTRIES: Array<[RegExp, string]> = [
  [/denmark|danmark|danish|copenhagen|københavn|aarhus|århus|odense|aalborg|zealand|sjælland|jutland|jylland|funen|fyn/i, 'DK'],
  [/sweden|sverige|swedish|stockholm|gothenburg|göteborg|malmö|malmo|uppsala/i, 'SE'],
  [/norway|norge|norwegian|oslo|bergen|trondheim|stavanger/i, 'NO'],
  [/finland|suomi|finnish|helsinki|espoo|tampere|turku/i, 'FI'],
];

export function thehubCountryCode(region: string): string | null {
  const r = region.trim();
  if (!r) return null;
  for (const [pattern, code] of COUNTRIES) if (pattern.test(r)) return code;
  return null;
}

export function buildThehubUrl(term: string, region: string, page = 1): string {
  const url = new URL('/api/v2/jobs', ORIGIN);
  url.searchParams.set('search', term);
  const country = thehubCountryCode(region);
  if (country) url.searchParams.set('countryCode', country);
  url.searchParams.set('page', String(page));
  return url.toString();
}

interface ThehubLocation {
  address?: string | null;
  locality?: string | null;
  country?: string | null;
}

interface ThehubJob {
  id?: string | null;
  title?: string | null;
  isRemote?: boolean | null;
  location?: ThehubLocation | null;
  company?: { name?: string | null } | null;
}

interface ThehubList {
  pages?: number;
  docs?: ThehubJob[];
}

function formatLocation(job: ThehubJob): string | null {
  const loc = job.location;
  const place = loc?.address?.trim() || [loc?.locality?.trim(), loc?.country?.trim()].filter(Boolean).join(', ');
  if (job.isRemote) return place ? `Remote — ${place}` : 'Remote';
  return place || null;
}

function toPosting(job: ThehubJob): RawPosting | null {
  const id = job.id?.trim();
  const title = job.title?.trim();
  const company = job.company?.name?.trim();
  if (!id || !title || !company) return null;
  return { externalId: id, title, company, location: formatLocation(job), url: `${ORIGIN}/jobs/${id}`, description: null, postedAt: null };
}

export function parseThehubList(data: unknown): { postings: RawPosting[]; pages: number } {
  const list = data as ThehubList | null;
  if (!Array.isArray(list?.docs)) throw new Error('The Hub: response has no docs array');
  const postings: RawPosting[] = [];
  for (const job of list.docs) {
    const p = toPosting(job);
    if (p) postings.push(p);
  }
  return { postings, pages: typeof list.pages === 'number' ? list.pages : 1 };
}

/** The HTML text of one job from `/api/jobs/single/<id>`, or null when it has none. */
export function parseThehubJob(data: unknown): string | null {
  const description = (data as { description?: unknown } | null)?.description;
  return typeof description === 'string' && description.trim() ? description.trim() : null;
}

async function* search(query: SearchQuery, ctx: FetchContext): AsyncGenerator<RawPosting> {
  const terms = query.terms.map((t) => t.trim()).filter(Boolean);
  const seen = new Set<string>();
  for (const term of terms) {
    for (let page = 1; page <= MAX_PAGES; page++) {
      if (ctx.signal.aborted) return;
      const url = buildThehubUrl(term, query.region, page);
      const res = await ctx.http.get(url, { headers: HEADERS });
      if (!res.ok) throw new Error(`The Hub: HTTP ${res.status} for ${url}`);
      const { postings, pages } = parseThehubList(await res.json());
      for (const p of postings) {
        if (ctx.signal.aborted) return;
        if (seen.has(p.externalId)) continue;
        seen.add(p.externalId);
        yield p;
      }
      if (postings.length === 0 || page >= pages) break;
    }
  }
}

async function fetchDescription(posting: { externalId: string }, ctx: FetchContext): Promise<string | null> {
  const res = await ctx.http.get(`${ORIGIN}/api/jobs/single/${encodeURIComponent(posting.externalId)}`, { headers: HEADERS });
  if (!res.ok) return null;
  return parseThehubJob(await res.json());
}

export const thehubAdapter: SourceAdapter = {
  id: 'thehub',
  name: 'The Hub',
  supports: { keywords: true, region: true },
  rate: { minDelayMs: 1000, maxConcurrent: 1 },
  search,
  fetchDescription,
  teaserOnly: true,
};
