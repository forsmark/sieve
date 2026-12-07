import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FetchContext, HttpResult, RawPosting } from '../adapter';
import { buildThehubUrl, parseThehubJob, parseThehubList, thehubAdapter, thehubCountryCode } from './thehub';

const list = readFileSync(new URL('./__fixtures__/thehub-list.json', import.meta.url), 'utf8');
const job = readFileSync(new URL('./__fixtures__/thehub-job.json', import.meta.url), 'utf8');

function fakeCtx(bodies: (url: string) => { body: string; status?: number }) {
  const urls: string[] = [];
  const get = vi.fn(async (url: string): Promise<HttpResult> => {
    urls.push(url);
    const { body, status = 200 } = bodies(url);
    return { status, ok: status < 400, url, text: async () => body, json: async <T>() => JSON.parse(body) as T };
  });
  const ctx: FetchContext = { http: { get }, signal: new AbortController().signal, log: () => {} };
  return { ctx, get, urls };
}

async function collect(it: AsyncIterable<RawPosting>): Promise<RawPosting[]> {
  const out: RawPosting[] = [];
  for await (const p of it) out.push(p);
  return out;
}

afterEach(() => vi.restoreAllMocks());

describe('thehubCountryCode', () => {
  it('maps Nordic countries and cities, and nothing else', () => {
    expect(thehubCountryCode('Copenhagen')).toBe('DK');
    expect(thehubCountryCode('Region Midtjylland, Århus')).toBe('DK');
    expect(thehubCountryCode('Stockholm')).toBe('SE');
    expect(thehubCountryCode('Oslo, Norway')).toBe('NO');
    expect(thehubCountryCode('Helsinki')).toBe('FI');
    expect(thehubCountryCode('Berlin')).toBeNull();
    expect(thehubCountryCode('  ')).toBeNull();
  });
});

describe('buildThehubUrl', () => {
  it('sets the term, the country and the page', () => {
    const url = new URL(buildThehubUrl('software engineer', 'Copenhagen', 2));
    expect(url.origin + url.pathname).toBe('https://thehub.io/api/v2/jobs');
    expect(url.searchParams.get('search')).toBe('software engineer');
    expect(url.searchParams.get('countryCode')).toBe('DK');
    expect(url.searchParams.get('page')).toBe('2');
  });

  it('leaves the country out when the region names no Nordic country', () => {
    expect(new URL(buildThehubUrl('developer', 'Berlin')).searchParams.has('countryCode')).toBe(false);
  });
});

describe('parseThehubList', () => {
  it('parses the recorded list', () => {
    const { postings, pages } = parseThehubList(JSON.parse(list));
    expect(pages).toBe(1);
    expect(postings).toHaveLength(3);
    expect(postings[0]).toEqual({
      externalId: '6af70399ddbdaaa5a7411b4a',
      title: 'Full-stack Developer',
      company: 'Aiomic',
      location: 'Copenhagen, Denmark',
      url: 'https://thehub.io/jobs/6af70399ddbdaaa5a7411b4a',
      description: null,
      postedAt: null,
    });
    expect(postings[2]).toMatchObject({ title: 'Senior .NET Developer', location: 'Remote' });
  });

  it('marks a remote job that has a place', () => {
    const data = JSON.parse(list);
    data.docs[0].isRemote = true;
    expect(parseThehubList(data).postings[0]!.location).toBe('Remote — Copenhagen, Denmark');
  });

  it('skips a job without a company name', () => {
    const data = JSON.parse(list);
    data.docs[0].company.name = ' ';
    expect(parseThehubList(data).postings.map((p) => p.externalId)).not.toContain('6af70399ddbdaaa5a7411b4a');
  });

  it('throws on a response without docs', () => {
    expect(() => parseThehubList({ error: 'nope' })).toThrow(/no docs array/);
  });
});

describe('parseThehubJob', () => {
  it('returns the HTML text of the job', () => {
    const text = parseThehubJob(JSON.parse(job));
    expect(text).toMatch(/^<h4>/);
    expect(text!.length).toBeGreaterThan(1000);
  });

  it('returns null without a description', () => {
    expect(parseThehubJob({ title: 'x' })).toBeNull();
  });
});

describe('thehubAdapter.search', () => {
  it('fetches each term through ctx.http and yields a job once', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { ctx, urls } = fakeCtx(() => ({ body: list }));
    const postings = await collect(thehubAdapter.search({ terms: ['developer', 'engineer'], region: 'Copenhagen' }, ctx));
    expect(postings).toHaveLength(3);
    expect(urls).toEqual([buildThehubUrl('developer', 'Copenhagen', 1), buildThehubUrl('engineer', 'Copenhagen', 1)]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('follows the pages up to the last one', async () => {
    const data = JSON.parse(list);
    data.pages = 2;
    const { ctx, urls } = fakeCtx(() => ({ body: JSON.stringify(data) }));
    await collect(thehubAdapter.search({ terms: ['developer'], region: '' }, ctx));
    expect(urls.map((u) => new URL(u).searchParams.get('page'))).toEqual(['1', '2']);
  });

  it('makes no request without search terms', async () => {
    const { ctx, get } = fakeCtx(() => ({ body: list }));
    expect(await collect(thehubAdapter.search({ terms: [' '], region: 'Copenhagen' }, ctx))).toEqual([]);
    expect(get).not.toHaveBeenCalled();
  });

  it('throws on an HTTP error', async () => {
    const { ctx } = fakeCtx(() => ({ body: '', status: 500 }));
    await expect(collect(thehubAdapter.search({ terms: ['developer'], region: '' }, ctx))).rejects.toThrow(/HTTP 500/);
  });
});

describe('thehubAdapter.fetchDescription', () => {
  it('reads the job from the API', async () => {
    const { ctx, urls } = fakeCtx(() => ({ body: job }));
    const text = await thehubAdapter.fetchDescription!({ externalId: '6b003a8c5d235286dea2e27f', url: 'https://thehub.io/jobs/6b003a8c5d235286dea2e27f' }, ctx);
    expect(urls).toEqual(['https://thehub.io/api/jobs/single/6b003a8c5d235286dea2e27f']);
    expect(text).toMatch(/edword/i);
  });

  it('returns null on an HTTP error', async () => {
    const { ctx } = fakeCtx(() => ({ body: '', status: 404 }));
    expect(await thehubAdapter.fetchDescription!({ externalId: 'x', url: 'https://thehub.io/jobs/x' }, ctx)).toBeNull();
  });
});
