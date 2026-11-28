import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { sqlite } from '../kernel/db';
import { subscribe } from '../kernel/events';
import { InvalidOutputError, ProviderUnavailableError } from '../llm';
import { getSetting, setSetting } from '../kernel/settings';
import { setLaneBlocked, whenIdle } from '../kernel/tasks';
import { clearPostings, clearPreview } from '../ingestion/clear';
import { ingestPosting } from '../ingestion/ingest';
import { setBackupDirForTests } from '../http/backup';
import { setTriage } from '../http/postings';
import { registerCoverLetterHandler, requestCoverLetter } from '../letters/service';
import { registerMatchingHandlers } from '../matching/handlers';
import { rescorePostings } from '../matching/rescore';
import { saveProfileEdits, savePreferences } from '../profile/service';
import { JUDGMENT, PROFILE, fakeClock, matchOf, postingOf, raw, resetAll, stubLlm, tasksOf, type StubLlm } from '../testing/helpers';
import { DEFAULT_PREFERENCES, type Preferences } from '../../shared/schemas';
import { AUTO_ANALYSES_PER_DAY, autoAnalysesLastDay, pruneAutoAnalysisLog, queueAutomaticAnalysis } from './auto';
import { deleteMatchAnalysis, registerMatchAnalysisHandler, requestMatchAnalyses, saveAnalysisSettings } from './service';

let stub: StubLlm;
const DAY = 86_400_000;

// Location has no weight, so the total equals the part score that every dimension gets.
const prefs = (patch: Partial<Preferences> = {}): Preferences => ({
  ...DEFAULT_PREFERENCES,
  weights: { skills: 1, experience: 1, preferences: 1, location: 0 },
  ...patch,
});

beforeEach(async () => {
  await resetAll();
  // Handlers stay registered across tests, and a test may hold the writing lane.
  setLaneBlocked('writing', false);
  stub = stubLlm();
  registerMatchingHandlers();
  saveProfileEdits(PROFILE);
  savePreferences(prefs());
});

/** The next postings get this total. */
function score(total: number) {
  stub.judgment = () => ({ ...JUDGMENT, skillsFit: total, experienceFit: total, preferenceFit: total });
}

let n = 0;
function add(title = 'Frontend Developer'): string {
  n++;
  const r = ingestPosting('a', raw({ externalId: `job-${n}`, title, company: `Company ${n}` }));
  if (r.status === 'invalid') throw new Error('invalid');
  return r.id;
}

function turnOn(threshold = 75) {
  saveAnalysisSettings({ ...getSetting('analysis'), autoEnabled: true, autoThreshold: threshold });
}

const analysisOf = (id: string) => sqlite.prepare('SELECT state FROM match_analyses WHERE posting_id = ?').get(id) as { state: string } | undefined;
const logRows = () => sqlite.prepare('SELECT posting_id FROM auto_analysis_log ORDER BY id').all() as Array<{ posting_id: string }>;

describe('automatic analysis', () => {
  it('queues no analysis for a first score of 90 while the user has not turned it on', async () => {
    expect(getSetting('analysis')).toMatchObject({ autoEnabled: false, autoThreshold: 75 });
    score(90);
    const id = add();
    await whenIdle();
    expect(matchOf(id)).toMatchObject({ state: 'scored', total_score: 90 });
    expect(analysisOf(id)).toBeUndefined();
    expect(tasksOf('match_analysis')).toHaveLength(0);
    expect(logRows()).toHaveLength(0);
  });

  it('queues an analysis behind requested work for a new posting whose first score is 75 at the threshold 75', async () => {
    // The writing lane is held, so the analysis stays queued.
    setLaneBlocked('writing', true);
    turnOn(75);
    score(75);
    const id = add();
    await whenIdle();
    expect(matchOf(id)!.total_score).toBe(75);
    expect(analysisOf(id)).toEqual({ state: 'pending' });
    expect(tasksOf('match_analysis')).toEqual([expect.objectContaining({ subject_id: id, state: 'pending', priority: -1 })]);
    expect(logRows()).toEqual([{ posting_id: id }]);
  });

  it('queues no analysis for a first score of 74 at the threshold 75', async () => {
    turnOn(75);
    score(74);
    const id = add();
    await whenIdle();
    expect(matchOf(id)!.total_score).toBe(74);
    expect(analysisOf(id)).toBeUndefined();
    expect(tasksOf('match_analysis')).toHaveLength(0);
  });

  it('queues no analysis for a first score of 80 after the user sets the threshold to 85', async () => {
    turnOn(75);
    turnOn(85);
    score(80);
    const id = add();
    await whenIdle();
    expect(matchOf(id)!.total_score).toBe(80);
    expect(analysisOf(id)).toBeUndefined();
  });

  it('queues no analysis when a rescore moves an already scored posting above the threshold', async () => {
    turnOn(75);
    score(60);
    const id = add();
    await whenIdle();
    score(95);
    rescorePostings([id]);
    await whenIdle();
    expect(matchOf(id)!.total_score).toBe(95);
    expect(analysisOf(id)).toBeUndefined();
    expect(logRows()).toHaveLength(0);
  });

  it('queues nothing for postings scored above the threshold before the user turned it on', async () => {
    score(90);
    const earlier = [add(), add()];
    await whenIdle();
    turnOn(75);
    await whenIdle();
    // A later rescore of those postings queues nothing either.
    rescorePostings(earlier);
    await whenIdle();
    for (const id of earlier) expect(analysisOf(id)).toBeUndefined();
    expect(tasksOf('match_analysis')).toHaveLength(0);
  });

  it('queues no second analysis when the user started one before the first score', async () => {
    registerMatchAnalysisHandler();
    turnOn(75);
    score(90);
    setSetting('matching.paused', true);
    const id = add();
    await whenIdle();
    expect(matchOf(id)!.first_scored_at).toBeNull();
    expect(requestMatchAnalyses([id])).toEqual([id]);
    await whenIdle();
    expect(analysisOf(id)).toEqual({ state: 'ready' });
    setSetting('matching.paused', false);
    await whenIdle();
    expect(matchOf(id)).toMatchObject({ state: 'scored', total_score: 90 });
    expect(stub.calls.analysis).toBe(1);
    expect(tasksOf('match_analysis')).toHaveLength(1);
    expect(logRows()).toHaveLength(0);
  });

  it('queues no analysis for a posting that the user dismissed before its first score, or that the automatic dismissal dismissed at it', async () => {
    // Dismissed by the user before the first score.
    turnOn(50);
    score(90);
    setSetting('matching.paused', true);
    const byUser = add();
    await whenIdle();
    setTriage(byUser, 'dismissed');
    setSetting('matching.paused', false);
    await whenIdle();
    expect(matchOf(byUser)!.total_score).toBe(90);
    expect(analysisOf(byUser)).toBeUndefined();

    // Dismissed automatically by the same first score, which is above the analysis threshold.
    savePreferences(prefs({ autoDismiss: { enabled: true, threshold: 90 } }));
    score(80);
    const byRule = add();
    await whenIdle();
    expect(matchOf(byRule)!.total_score).toBe(80);
    expect(postingOf(byRule)).toMatchObject({ triage_status: 'dismissed', triage_origin: 'auto' });
    expect(analysisOf(byRule)).toBeUndefined();
    expect(logRows()).toHaveLength(0);
  });
});

describe('order in the writing lane', () => {
  /** The titles of the postings, in the order the writing model got them. */
  let order: string[];

  beforeEach(() => {
    order = [];
    registerMatchAnalysisHandler();
    registerCoverLetterHandler();
    const analysis = stub.analysis;
    stub.analysis = () => {
      order.push(`analysis ${/Title: (.*)/.exec(stub.lastAnalysisInput)![1]}`);
      return analysis();
    };
    const letter = stub.letter;
    stub.letter = () => {
      order.push(`letter ${/Title: (.*)/.exec(stub.lastLetterInput)?.[1] ?? '?'}`);
      return letter();
    };
  });

  /** Two automatic analyses wait while the writing lane is held. */
  async function twoWaiting(): Promise<[string, string]> {
    turnOn(75);
    score(90);
    setLaneBlocked('writing', true);
    const ids: [string, string] = [add('Auto One'), add('Auto Two')];
    await whenIdle();
    expect(tasksOf('match_analysis').map((t) => [t.subject_id, t.state, t.priority])).toEqual([
      [ids[0], 'pending', -1],
      [ids[1], 'pending', -1],
    ]);
    return ids;
  }

  it('runs a requested cover letter and a requested analysis of another posting before the automatic analyses that wait', async () => {
    score(40);
    const other = add('Requested');
    await whenIdle();
    await twoWaiting();
    requestCoverLetter(other, null);
    requestMatchAnalyses([other]);
    setLaneBlocked('writing', false);
    await whenIdle();
    expect(order).toEqual(['letter Requested', 'analysis Requested', 'analysis Auto One', 'analysis Auto Two']);
  });

  it('runs a waiting automatic analysis that the user asks for before the other automatic analyses', async () => {
    const [, second] = await twoWaiting();
    // The analysis is already pending. The request adds no task, raises the waiting one, and counts it as started.
    expect(requestMatchAnalyses([second])).toEqual([second]);
    expect(tasksOf('match_analysis').find((t) => t.subject_id === second)).toMatchObject({ state: 'pending', priority: 0, payload: '{}' });
    // A second request for it finds no automatic analysis left to raise.
    expect(requestMatchAnalyses([second])).toEqual([]);
    setLaneBlocked('writing', false);
    await whenIdle();
    expect(order).toEqual(['analysis Auto Two', 'analysis Auto One']);
  });
});

describe('automatic analysis limit', () => {
  /** Queues the given number of automatic analyses through first scores. */
  async function queueAutomatic(count: number): Promise<string[]> {
    turnOn(75);
    score(90);
    const ids = Array.from({ length: count }, () => add());
    await whenIdle();
    return ids;
  }

  it('keeps the table of queued automatic analyses in a freshly migrated database', () => {
    expect(sqlite.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'auto_analysis_log'`).get()).toEqual({ name: 'auto_analysis_log' });
  });

  it('queues no analysis after 20 in the last 24 hours, and the user can still start one by hand', async () => {
    fakeClock();
    const ids = await queueAutomatic(AUTO_ANALYSES_PER_DAY);
    expect(AUTO_ANALYSES_PER_DAY).toBe(20);
    for (const id of ids) expect(analysisOf(id)).toBeDefined();
    expect(autoAnalysesLastDay()).toBe(20);

    const late = add();
    await whenIdle();
    expect(matchOf(late)!.total_score).toBe(90);
    expect(analysisOf(late)).toBeUndefined();
    expect(autoAnalysesLastDay()).toBe(20);

    expect(requestMatchAnalyses([late])).toEqual([late]);
    expect(analysisOf(late)).toBeDefined();
    expect(tasksOf('match_analysis').find((t) => t.subject_id === late)).toMatchObject({ priority: 0 });
  });

  it('queues an analysis again once the oldest of the last 20 was queued more than 24 hours ago', async () => {
    const clock = fakeClock();
    await queueAutomatic(1);
    clock.advance(60_000);
    await queueAutomatic(AUTO_ANALYSES_PER_DAY - 1);
    const blocked = add();
    await whenIdle();
    expect(analysisOf(blocked)).toBeUndefined();

    // The first one is now more than 24 hours old. The other 19 are not.
    clock.advance(DAY - 60_000 + 1000);
    expect(autoAnalysesLastDay()).toBe(19);
    const next = add();
    await whenIdle();
    expect(analysisOf(next)).toBeDefined();
    expect(autoAnalysesLastDay()).toBe(20);
  });

  it('does not count analyses that the user starts by hand', async () => {
    score(90);
    const byHand = [add(), add(), add()];
    await whenIdle();
    expect(requestMatchAnalyses(byHand)).toEqual(byHand);
    expect(autoAnalysesLastDay()).toBe(0);
    expect(logRows()).toHaveLength(0);
  });

  it('still counts an automatic analysis that the user removed, or that a clear of the postings deleted, within 24 hours', async () => {
    setBackupDirForTests(mkdtempSync(join(tmpdir(), 'sieve-backup-')));
    fakeClock();
    const ids = await queueAutomatic(AUTO_ANALYSES_PER_DAY);
    expect(deleteMatchAnalysis(ids[0]!)).toBe(true);
    expect(autoAnalysesLastDay()).toBe(20);

    await clearPostings(clearPreview());
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM match_analyses').get()).toEqual({ n: 0 });
    expect(autoAnalysesLastDay()).toBe(20);

    const after = add();
    await whenIdle();
    expect(matchOf(after)!.total_score).toBe(90);
    expect(analysisOf(after)).toBeUndefined();
  });

  it('leaves no analysis and frees the place when an automatic analysis fails because Claude Code is not available', async () => {
    registerMatchAnalysisHandler();
    const updated: string[] = [];
    const stop = subscribe((e) => {
      if (e.type === 'posting.updated') updated.push(e.postingId);
    });
    stub.analysis = () => {
      throw new ProviderUnavailableError('the claude command is not logged in: Not logged in');
    };
    const [id] = await queueAutomatic(1);
    stop();
    expect(stub.calls.analysis).toBe(1);
    expect(analysisOf(id!)).toBeUndefined();
    expect(logRows()).toHaveLength(0);
    expect(autoAnalysesLastDay()).toBe(0);
    // The card hears that the posting changed: first the queued analysis, then its removal.
    expect(updated.filter((p) => p === id)).toHaveLength(2);
  });

  it('keeps a failed automatic analysis and its place in the limit when the model output is invalid', async () => {
    registerMatchAnalysisHandler();
    stub.analysis = () => ({ verdict: 'maybe' });
    const [id] = await queueAutomatic(1);
    expect(sqlite.prepare('SELECT state, error FROM match_analyses WHERE posting_id = ?').get(id)).toMatchObject({
      state: 'failed',
      error: expect.any(String),
    });
    expect(autoAnalysesLastDay()).toBe(1);
  });

  it('keeps an automatic analysis that timed out as failed with the cause, and counts it toward the limit', async () => {
    registerMatchAnalysisHandler();
    // The error the Claude Code client throws when it stops a call at its time limit.
    stub.analysis = () => {
      throw new InvalidOutputError('the claude command timed out and was stopped');
    };
    const [id] = await queueAutomatic(1);
    expect(stub.calls.analysis).toBe(1);
    expect(sqlite.prepare('SELECT state, error FROM match_analyses WHERE posting_id = ?').get(id)).toEqual({
      state: 'failed',
      error: 'the claude command timed out and was stopped',
    });
    expect(logRows()).toEqual([{ posting_id: id }]);
    expect(autoAnalysesLastDay()).toBe(1);
  });

  it('reports the failure of an automatic analysis that the user asked for while it waited, as for any request', async () => {
    registerMatchAnalysisHandler();
    setLaneBlocked('writing', true);
    const [id] = await queueAutomatic(1);
    expect(requestMatchAnalyses([id!])).toEqual([id]);
    stub.analysis = () => {
      throw new ProviderUnavailableError('the claude command is not available: spawn claude ENOENT');
    };
    setLaneBlocked('writing', false);
    await whenIdle();
    expect(sqlite.prepare('SELECT state, error FROM match_analyses WHERE posting_id = ?').get(id)).toEqual({
      state: 'failed',
      error: 'the claude command is not available: spawn claude ENOENT',
    });
    expect(autoAnalysesLastDay()).toBe(1);
  });

  it('prunes log rows older than 7 days and keeps newer ones', async () => {
    const clock = fakeClock();
    await queueAutomatic(1);
    clock.advance(7 * DAY - 60_000);
    await queueAutomatic(1);
    clock.advance(120_000);
    pruneAutoAnalysisLog();
    expect(logRows()).toHaveLength(1);
  });

  it('queues nothing for a posting that does not exist', () => {
    turnOn(0);
    expect(queueAutomaticAnalysis('nope', 100)).toBe(false);
    expect(logRows()).toHaveLength(0);
  });
});
