import { sqlite } from '../kernel/db';
import { isoAfter, nowIso } from '../kernel/clock';
import { publish } from '../kernel/events';
import { getSetting } from '../kernel/settings';
import { enqueue } from '../kernel/tasks';

// This module imports only kernel modules, so `matching/handlers.ts` can import it without a cycle through `analysis/service.ts`.

/** The most automatic analyses queued in any 24 hours. Each one is a call of the analysis model. */
export const AUTO_ANALYSES_PER_DAY = 20;

/** Automatic analyses wait behind requested writing work, which has priority 0. */
export const AUTO_ANALYSIS_PRIORITY = -1;

const DAY_MS = 86_400_000;

/** The number of automatic analyses queued in the last 24 hours. */
export function autoAnalysesLastDay(): number {
  const row = sqlite.prepare('SELECT COUNT(*) AS n FROM auto_analysis_log WHERE queued_at > ?').get(isoAfter(-DAY_MS)) as { n: number };
  return row.n;
}

/**
 * Called when a posting gets its first score, after the automatic dismissal.
 * Queues an analysis when the option is on, the score reaches the threshold, the posting is not dismissed,
 * has no analysis in any state, and the limit of the last 24 hours is not reached.
 * Returns true when it queued one.
 */
export function queueAutomaticAnalysis(postingId: string, total: number): boolean {
  const s = getSetting('analysis');
  if (!s.autoEnabled || total < s.autoThreshold) return false;
  return sqlite.transaction(() => {
    // Read again here: the automatic dismissal of the same score ran just before.
    const posting = sqlite.prepare('SELECT triage_status FROM postings WHERE id = ?').get(postingId) as { triage_status: string } | undefined;
    if (!posting || posting.triage_status === 'dismissed') return false;
    if (sqlite.prepare('SELECT 1 FROM match_analyses WHERE posting_id = ?').get(postingId)) return false;
    if (autoAnalysesLastDay() >= AUTO_ANALYSES_PER_DAY) return false;
    const now = nowIso();
    sqlite.prepare(`INSERT INTO match_analyses (posting_id, state, updated_at) VALUES (?, 'pending', ?)`).run(postingId, now);
    sqlite.prepare('INSERT INTO auto_analysis_log (posting_id, queued_at) VALUES (?, ?)').run(postingId, now);
    enqueue('match_analysis', postingId, { priority: AUTO_ANALYSIS_PRIORITY, payload: { auto: true } });
    publish({ type: 'posting.updated', postingId });
    return true;
  })();
}

/**
 * The user asked for the analysis of a posting whose automatic analysis waits or runs.
 * It becomes a requested one: it moves up to the priority of requested work, and a failure is reported as for any request.
 * Returns true when an automatic analysis existed.
 */
export function takeOverAutomaticAnalysis(postingId: string): boolean {
  const r = sqlite
    .prepare(
      `UPDATE tasks SET priority = MAX(priority, 0), payload = '{}'
       WHERE kind = 'match_analysis' AND subject_id = ? AND state IN ('pending', 'running') AND json_extract(payload, '$.auto') = 1`,
    )
    .run(postingId);
  return r.changes > 0;
}

/** True while the task is an automatic analysis that nobody asked for. The handler reads it again when the call fails. */
export function isAutomaticTask(taskId: number): boolean {
  const row = sqlite.prepare(`SELECT json_extract(payload, '$.auto') AS auto FROM tasks WHERE id = ?`).get(taskId) as { auto: number | null } | undefined;
  return row?.auto === 1;
}

/**
 * An automatic analysis failed because Claude Code is not available. Nobody asked for it, so the posting shows no analysis,
 * and it gives its place back to the limit.
 */
export function dropAutomaticAnalysis(postingId: string): void {
  sqlite.transaction(() => {
    sqlite.prepare(`DELETE FROM match_analyses WHERE posting_id = ? AND content_json IS NULL`).run(postingId);
    sqlite.prepare('DELETE FROM auto_analysis_log WHERE id = (SELECT MAX(id) FROM auto_analysis_log WHERE posting_id = ?)').run(postingId);
  })();
  publish({ type: 'posting.updated', postingId });
}

/** Deletes log rows older than the given age. The limit reads only the last 24 hours. */
export function pruneAutoAnalysisLog(olderThanMs = 7 * DAY_MS): void {
  sqlite.prepare('DELETE FROM auto_analysis_log WHERE queued_at < ?').run(isoAfter(-olderThanMs));
}
