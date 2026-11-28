import { sqlite, parseJson } from './db';
import { nowIso } from './clock';
import { CLAUDE_EFFORT_IDS, CLAUDE_MODEL_IDS, type ClaudeEffort, type ClaudeModel } from '../llm/claude-code';

/** Typed settings with defaults. Every setting is one JSON value in the settings table. */
export interface SettingsMap {
  search: { terms: string[]; region: string };
  'sources.disabled': string[];
  llm: {
    provider: 'local' | 'claude-code';
    baseUrl: string;
    model: string;
    apiKey: string;
    /** The model and effort of matching with the Claude Code provider. */
    claudeModel: ClaudeModel;
    claudeEffort: ClaudeEffort;
  };
  /** The expanded analysis: its model and effort, and the automatic analysis of postings with a high first score. */
  analysis: {
    model: ClaudeModel;
    effort: ClaudeEffort;
    autoEnabled: boolean;
    autoThreshold: number;
  };
  'matching.paused': boolean;
  notifications: {
    enabled: boolean;
    server: string;
    topic: string | null;
    threshold: number;
    windowSeconds: number;
  };
  'app.baseUrl': string;
  backup: { intervalHours: number; keep: number; lastAt: string | null };
}

export const SETTING_DEFAULTS: SettingsMap = {
  search: { terms: [], region: '' },
  'sources.disabled': [],
  llm: { provider: 'local', baseUrl: 'http://localhost:11434', model: 'gemma3:27b', apiKey: '', claudeModel: 'claude-haiku-5-5', claudeEffort: 'low' },
  analysis: { model: 'claude-fable-5-2', effort: 'medium', autoEnabled: false, autoThreshold: 75 },
  'matching.paused': false,
  notifications: { enabled: false, server: 'https://ntfy.sh', topic: null, threshold: 80, windowSeconds: 120 },
  'app.baseUrl': 'http://localhost:3000',
  backup: { intervalHours: 6, keep: 10, lastAt: null },
};

const isModel = (id: unknown): id is ClaudeModel => (CLAUDE_MODEL_IDS as readonly unknown[]).includes(id);
const isEffort = (id: unknown): id is ClaudeEffort => (CLAUDE_EFFORT_IDS as readonly unknown[]).includes(id);

/**
 * A stored Claude model or effort outside the lists, from an older version or an edit by hand, reads as the default.
 * So the clients never pass it to the `claude` command, and the forms can always save.
 */
const CHECK: { [K in keyof SettingsMap]?: (v: SettingsMap[K]) => SettingsMap[K] } = {
  llm: (v) => ({
    ...v,
    claudeModel: isModel(v.claudeModel) ? v.claudeModel : SETTING_DEFAULTS.llm.claudeModel,
    claudeEffort: isEffort(v.claudeEffort) ? v.claudeEffort : SETTING_DEFAULTS.llm.claudeEffort,
  }),
  analysis: (v) => ({
    ...v,
    model: isModel(v.model) ? v.model : SETTING_DEFAULTS.analysis.model,
    effort: isEffort(v.effort) ? v.effort : SETTING_DEFAULTS.analysis.effort,
  }),
};

export function getSetting<K extends keyof SettingsMap>(key: K): SettingsMap[K] {
  const value = readSetting(key);
  const check = CHECK[key] as ((v: SettingsMap[K]) => SettingsMap[K]) | undefined;
  return check ? check(value) : value;
}

function readSetting<K extends keyof SettingsMap>(key: K): SettingsMap[K] {
  const row = sqlite.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  const fallback = SETTING_DEFAULTS[key];
  if (!row) return structuredClone(fallback);
  const stored = parseJson<SettingsMap[K] | null>(row.value, null);
  if (stored === null) return structuredClone(fallback);
  if (typeof fallback === 'object' && !Array.isArray(fallback) && fallback !== null) {
    return { ...(fallback as object), ...(stored as object) } as SettingsMap[K];
  }
  return stored;
}

export function setSetting<K extends keyof SettingsMap>(key: K, value: SettingsMap[K]): void {
  sqlite
    .prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .run(key, JSON.stringify(value), nowIso());
}
