import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AnalysisSettingsDto, ClearPreviewDto, LlmSettingsDto, SourceDto } from '../../../../shared/api';
import { STATUS, mockApi, renderApp } from '../../test-utils';
import { resetToastsForTests } from '../../lib/toast';
import { mockMedia } from '../../test/media';

const LLM: LlmSettingsDto = {
  provider: 'local',
  baseUrl: 'http://localhost:11434',
  model: 'local-model',
  apiKey: '',
  claudeEffort: 'low',
  claudeModel: 'claude-haiku-5-5',
  writingModel: 'claude-fable-5-2',
  writingEffort: 'medium',
  claudeModels: [
    { id: 'claude-haiku-5-5', label: 'Haiku 5.5' },
    { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5' },
    { id: 'claude-opus-5-5', label: 'Opus 5.5' },
    { id: 'claude-fable-5-2', label: 'Fable 5.2' },
  ],
  claudeEfforts: [
    { id: 'low', label: 'Low' },
    { id: 'medium', label: 'Medium' },
    { id: 'high', label: 'High' },
    { id: 'xhigh', label: 'Extra high' },
  ],
};

function source(id: string, name: string, keywords: boolean): SourceDto {
  return { id, name, enabled: true, supports: { keywords, region: true }, lastResult: null, lastRunAt: null };
}

/**
 * Opens the settings page with the routes of the sources and the language model.
 * The other sections of the page get no route, so they show their error state.
 */
function setup(settings: LlmSettingsDto, sources: SourceDto[] = []) {
  const api = mockApi({
    'GET /api/auth/me': () => ({ authRequired: false, authenticated: true }),
    'GET /api/status': () => STATUS,
    'GET /api/sources': () => sources,
    'GET /api/llm': () => ({ settings, available: true }),
  });
  const user = userEvent.setup();
  renderApp('/settings');
  return { api, user };
}

describe('settings', () => {
  beforeEach(() => resetToastsForTests());
  afterEach(() => {
    vi.unstubAllGlobals();
    resetToastsForTests();
  });

  it('states that data leaves the machine when the user selects the Claude Code provider, and not for the local provider', async () => {
    const { user, api } = setup(LLM);
    const section = within(await screen.findByRole('region', { name: 'Language model' }));
    const local = await section.findByRole('radio', { name: 'Local endpoint' });
    const claude = section.getByRole('radio', { name: 'Claude Code' });
    expect(local).toBeChecked();
    expect(section.queryByText('Your data leaves this machine.')).not.toBeInTheDocument();

    await user.click(claude);
    expect(claude).toBeChecked();
    expect(section.getByText('Your data leaves this machine.')).toBeInTheDocument();
    expect(section.getByText(/posting text and your profile data are sent to Anthropic's hosted service/)).toBeInTheDocument();

    await user.click(local);
    expect(local).toBeChecked();
    expect(section.queryByText('Your data leaves this machine.')).not.toBeInTheDocument();
    // The selection alone stores nothing.
    expect(api.calls.filter((c) => c.method !== 'GET')).toHaveLength(0);
  });

  it('shows the statement at once when Claude Code is the stored provider', async () => {
    setup({ ...LLM, provider: 'claude-code' });
    const section = within(await screen.findByRole('region', { name: 'Language model' }));
    expect(await section.findByRole('radio', { name: 'Claude Code' })).toBeChecked();
    expect(section.getByText('Your data leaves this machine.')).toBeInTheDocument();
  });

  it('saves the Claude model and effort that the user selects', async () => {
    const api = mockApi({
      'GET /api/auth/me': () => ({ authRequired: false, authenticated: true }),
      'GET /api/status': () => STATUS,
      'GET /api/sources': () => [],
      'GET /api/llm': () => ({ settings: { ...LLM, provider: 'claude-code' }, available: true }),
      'PUT /api/llm': (c) => ({ saved: true, health: { reachable: true, modelAvailable: true }, settings: { ...LLM, ...(c.body as object) } }),
    });
    const user = userEvent.setup();
    renderApp('/settings');
    const section = within(await screen.findByRole('region', { name: 'Language model' }));
    const model = await section.findByRole('combobox', { name: 'Model' });
    const effort = section.getByRole('combobox', { name: 'Effort' });
    expect(model).toHaveValue('claude-haiku-5-5');
    expect(effort).toHaveValue('low');
    // The lists come from the server. Extra high is the top effort, and max is not offered.
    expect(
      within(model)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Haiku 5.5', 'Sonnet 5.5', 'Opus 5.5', 'Fable 5.2']);
    expect(
      within(effort)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Low', 'Medium', 'High', 'Extra high']);

    await user.selectOptions(model, 'Sonnet 5.5');
    await user.selectOptions(effort, 'Extra high');
    await user.click(section.getByRole('button', { name: 'Save and test' }));
    await waitFor(() =>
      expect(api.calls.find((c) => c.method === 'PUT' && c.path === '/api/llm')?.body).toMatchObject({
        provider: 'claude-code',
        claudeModel: 'claude-sonnet-5-5',
        claudeEffort: 'xhigh',
      }),
    );
  });

  it('names only the CV digest and the cover letters in the note about the fixed model', async () => {
    setup(LLM);
    const section = within(await screen.findByRole('region', { name: 'Language model' }));
    const note = (await section.findByText(/always use/)).closest('[role="note"]') as HTMLElement;
    expect(note).toHaveTextContent('The CV digest and cover letters always use Fable 5.2 at medium effort.');
    expect(note).not.toHaveTextContent(/analysis/i);
  });

  it('warns the user when no search terms are saved', async () => {
    mockApi({
      'GET /api/auth/me': () => ({ authRequired: false, authenticated: true }),
      'GET /api/status': () => STATUS,
      'GET /api/sources': () => [],
      'GET /api/llm': () => ({ settings: LLM, available: true }),
      'GET /api/search': () => ({ terms: [], region: 'Denmark' }),
    });
    renderApp('/settings');
    const section = within(await screen.findByRole('region', { name: 'Search' }));
    expect(await section.findByText(/^No search terms yet\./)).toBeInTheDocument();
    expect(section.queryByRole('list', { name: 'Search terms' })).not.toBeInTheDocument();
  });

  it('gives the section links, the term remove buttons and the backup link a 44px area on a touch screen', async () => {
    mockApi({
      'GET /api/auth/me': () => ({ authRequired: false, authenticated: true }),
      'GET /api/status': () => STATUS,
      'GET /api/sources': () => [],
      'GET /api/llm': () => ({ settings: LLM, available: true }),
      'GET /api/search': () => ({ terms: ['platform engineer'], region: '' }),
      'GET /api/backups': () => ({
        backups: [{ name: 'sieve-20261126-121331.db', size: 192_512, createdAt: '2026-11-26T12:13:31Z' }],
        settings: { intervalHours: 6, keep: 10, lastAt: '2026-11-26T12:13:31Z' },
      }),
    });
    renderApp('/settings');
    // The section links were 19px rows 4px apart. On a touch screen each is a 44px row, and the rows touch.
    const sections = await screen.findByRole('navigation', { name: 'Settings sections' });
    expect(sections).toHaveClass('touch:gap-y-0');
    for (const link of within(sections).getAllByRole('link')) expect(link).toHaveClass('touch:min-h-11', 'touch:min-w-11', 'touch:inline-flex');
    // The remove button of a search term was 26 by 19px.
    expect(await screen.findByRole('button', { name: 'Remove platform engineer' })).toHaveClass('touch:size-11');
    // The backup link keeps its text size; an invisible area reaches 16px above and below it.
    const download = await screen.findByRole('link', { name: /^Download/ });
    expect(download).toHaveClass('relative', 'touch:after:absolute', 'touch:after:-inset-y-4');
  });

  it('shows that a source without keyword search ignores the search terms', async () => {
    setup(LLM, [source('remoteok', 'Remote OK', false), source('jobindex', 'Jobindex', true)]);
    const section = within(await screen.findByRole('region', { name: 'Sources' }));
    await section.findByRole('switch', { name: /Remote OK/ });
    const rowOf = (name: RegExp) => {
      const row = section.getAllByRole('listitem').find((li) => within(li).queryByRole('switch', { name }));
      if (!row) throw new Error(`No source row matches ${name}.`);
      return within(row);
    };

    expect(rowOf(/Remote OK/).getByText(/^Ignores search terms\b/)).toBeInTheDocument();
    expect(rowOf(/Remote OK/).queryByText(/Uses search terms/)).not.toBeInTheDocument();
    expect(rowOf(/Jobindex/).getByText(/^Uses search terms\b/)).toBeInTheDocument();
    expect(rowOf(/Jobindex/).queryByText(/Ignores search terms/)).not.toBeInTheDocument();
  });

  it('tests a provider with the settings the user entered and reports whether it responds and whether the model is available', async () => {
    const api = mockApi({
      'GET /api/auth/me': () => ({ authRequired: false, authenticated: true }),
      'GET /api/status': () => STATUS,
      'GET /api/sources': () => [],
      'GET /api/llm': () => ({ settings: { ...LLM, provider: 'claude-code' }, available: true }),
      'PUT /api/llm': (c) => ({
        saved: true,
        health: { reachable: true, modelAvailable: false, detail: 'The model qwen3 is not installed.' },
        settings: { ...LLM, ...(c.body as object) },
      }),
    });
    const user = userEvent.setup();
    renderApp('/settings');
    const section = within(await screen.findByRole('region', { name: 'Language model' }));
    await user.click(await section.findByRole('radio', { name: 'Local endpoint' }));
    const address = section.getByLabelText('Endpoint address');
    await user.clear(address);
    await user.type(address, 'http://gpu-box:11434');
    const model = section.getByLabelText('Model');
    await user.clear(model);
    await user.type(model, 'qwen3');
    await user.click(section.getByRole('button', { name: 'Save and test' }));

    // The request carries the entered settings, and the result names both checks.
    await waitFor(() =>
      expect(api.calls.find((c) => c.method === 'PUT' && c.path === '/api/llm')?.body).toMatchObject({
        provider: 'local',
        baseUrl: 'http://gpu-box:11434',
        model: 'qwen3',
      }),
    );
    const result = await section.findByText(/Provider:/);
    expect(result.closest('[role="status"]')).toHaveTextContent('Provider: responds. Model: not available.');
    expect(section.getByText('The model qwen3 is not installed.')).toBeInTheDocument();
  });
});

const ANALYSIS: AnalysisSettingsDto = {
  model: 'claude-fable-5-2',
  effort: 'medium',
  autoEnabled: false,
  autoThreshold: 75,
  claudeModels: LLM.claudeModels,
  claudeEfforts: LLM.claudeEfforts,
  autoQueuedLastDay: 0,
  autoLimit: 20,
};

describe('expanded analysis', () => {
  beforeEach(() => resetToastsForTests());
  afterEach(() => {
    vi.unstubAllGlobals();
    resetToastsForTests();
  });

  function setupAnalysis(initial: AnalysisSettingsDto = ANALYSIS) {
    // The test changes what the server returns, as a new automatic analysis does.
    const server = { settings: initial };
    const api = mockApi({
      'GET /api/auth/me': () => ({ authRequired: false, authenticated: true }),
      'GET /api/status': () => STATUS,
      'GET /api/sources': () => [],
      'GET /api/llm': () => ({ settings: LLM, available: true }),
      'GET /api/analysis/settings': () => server.settings,
      'PUT /api/analysis/settings': (c) => ({ ...server.settings, ...(c.body as object) }),
    });
    const user = userEvent.setup();
    const { queryClient } = renderApp('/settings');
    return { api, user, server, queryClient };
  }
  const region = async () => within(await screen.findByRole('region', { name: 'Expanded analysis' }));
  /** The count line. Its number is a span of its own. */
  const countOf = (section: ReturnType<typeof within>) =>
    section.findByText((_: string, el: Element | null) => el?.tagName === 'P' && !!el.textContent?.startsWith('Automatic analyses in the last 24 hours'));

  it('follows the language model section, with a link in the section navigation', async () => {
    setupAnalysis();
    const nav = within(await screen.findByRole('navigation', { name: 'Settings sections' }));
    const links = nav.getAllByRole('link').map((l) => l.textContent);
    expect(links.indexOf('Expanded analysis')).toBe(links.indexOf('Language model') + 1);
    expect(nav.getByRole('link', { name: 'Expanded analysis' })).toHaveAttribute('href', '#analysis');
    const llm = await screen.findByRole('region', { name: 'Language model' });
    const analysis = await screen.findByRole('region', { name: 'Expanded analysis' });
    expect(llm.compareDocumentPosition(analysis) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows Fable 5.2 at medium effort and the automatic analysis off with the threshold 75 by default', async () => {
    const { user } = setupAnalysis();
    const section = await region();
    expect(await section.findByRole('combobox', { name: 'Model' })).toHaveDisplayValue('Fable 5.2');
    expect(section.getByRole('combobox', { name: 'Effort' })).toHaveDisplayValue('Medium');
    const auto = section.getByRole('checkbox', { name: 'Analyze new postings that score high' });
    expect(auto).not.toBeChecked();
    // The threshold field shows only while the automatic analysis is on.
    expect(section.queryByLabelText('Score threshold')).not.toBeInTheDocument();
    await user.click(auto);
    expect(section.getByLabelText('Score threshold')).toHaveValue(75);
  });

  it('saves the model, the effort, the switch and the threshold that the user chooses', async () => {
    const { api, user } = setupAnalysis();
    const section = await region();
    await user.selectOptions(await section.findByRole('combobox', { name: 'Model' }), 'Opus 5.5');
    await user.selectOptions(section.getByRole('combobox', { name: 'Effort' }), 'High');
    await user.click(section.getByRole('checkbox', { name: 'Analyze new postings that score high' }));
    const threshold = section.getByLabelText('Score threshold');
    await user.clear(threshold);
    await user.type(threshold, '82');
    await user.click(section.getByRole('button', { name: 'Save analysis settings' }));
    await waitFor(() =>
      expect(api.calls.find((c) => c.method === 'PUT' && c.path === '/api/analysis/settings')?.body).toEqual({
        model: 'claude-opus-5-5',
        effort: 'high',
        autoEnabled: true,
        autoThreshold: 82,
      }),
    );
  });

  it('states that each analysis sends the CV text and the posting text to Anthropic and counts against the Claude usage', async () => {
    setupAnalysis();
    const section = await region();
    const note = await section.findByRole('note');
    expect(note).toHaveTextContent('Each analysis sends your CV text and the posting text to Anthropic and counts against your Claude usage.');
  });

  it('states how many of the 20 automatic analyses were queued in the last 24 hours', async () => {
    setupAnalysis({ ...ANALYSIS, autoEnabled: true, autoQueuedLastDay: 12 });
    const section = await region();
    expect(await countOf(section)).toHaveTextContent(/^Automatic analyses in the last 24 hours: 12 of 20\.$/);
  });

  it('keeps the unsaved choices when a new count arrives from the server', async () => {
    const { user, server, queryClient } = setupAnalysis({ ...ANALYSIS, autoQueuedLastDay: 3 });
    const section = await region();
    const model = await section.findByRole('combobox', { name: 'Model' });
    await user.selectOptions(model, 'Opus 5.5');
    await user.click(section.getByRole('checkbox', { name: 'Analyze new postings that score high' }));

    server.settings = { ...ANALYSIS, autoQueuedLastDay: 4 };
    await act(() => queryClient.invalidateQueries({ queryKey: ['analysis-settings'] }));
    await waitFor(async () => expect(await countOf(section)).toHaveTextContent('Automatic analyses in the last 24 hours: 4 of 20.'));
    expect(section.getByRole('combobox', { name: 'Model' })).toHaveDisplayValue('Opus 5.5');
    expect(section.getByRole('checkbox', { name: 'Analyze new postings that score high' })).toBeChecked();
    expect(section.getByRole('button', { name: 'Save analysis settings' })).toBeEnabled();
  });

  it('says that new postings get none and a start by hand still works when the limit is used up', async () => {
    setupAnalysis({ ...ANALYSIS, autoEnabled: true, autoQueuedLastDay: 20 });
    const section = await region();
    expect(await countOf(section)).toHaveTextContent(
      'Automatic analyses in the last 24 hours: 20 of 20. New postings get none until the oldest is 24 hours old. You can still start an analysis by hand.',
    );
  });
});

describe('postings', () => {
  beforeEach(() => resetToastsForTests());
  afterEach(() => {
    vi.unstubAllGlobals();
    resetToastsForTests();
  });

  /** Opens the settings page with the clear routes. The server keeps the counts the test gives until a clear. */
  function setupClear(preview: ClearPreviewDto, status = STATUS) {
    const server = { preview };
    const api = mockApi({
      'GET /api/auth/me': () => ({ authRequired: false, authenticated: true }),
      'GET /api/status': () => status,
      'GET /api/postings/clear': () => server.preview,
      'POST /api/postings/clear': (call) => {
        const confirmed = call.body as { delete: number; saved: number };
        if (confirmed.delete !== server.preview.delete || confirmed.saved !== server.preview.saved) {
          return new Response(JSON.stringify({ error: 'The postings changed after the page counted them. Check the new counts and delete again.' }), {
            status: 409,
          });
        }
        const result = { deleted: server.preview.delete, kept: server.preview.keep, backup: 'sieve-20261125-200000.db' };
        server.preview = { delete: 0, keep: server.preview.keep, withApplication: server.preview.withApplication, saved: 0 };
        return result;
      },
    });
    const user = userEvent.setup();
    renderApp('/settings');
    const posts = () => api.calls.filter((c) => c.method === 'POST' && c.path === '/api/postings/clear');
    return { user, posts, server };
  }

  it('states how many postings go and how many stay, and deletes nothing before the second click', async () => {
    const { user, posts } = setupClear({ delete: 406, keep: 6, withApplication: 6, saved: 4 });
    const section = within(await screen.findByRole('region', { name: 'Postings' }));

    expect(await section.findByText('412 postings are stored. 6 have an application and stay when you delete the others.')).toBeInTheDocument();
    expect(section.getByText('This includes 4 saved postings.')).toBeInTheDocument();
    await user.click(section.getByRole('button', { name: 'Delete 406 postings' }));

    expect(section.getByRole('button', { name: 'Yes, delete 406 postings' })).toBeInTheDocument();
    expect(section.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it('deletes after the second click, names the backup, and shows the new counts', async () => {
    const { user, posts } = setupClear({ delete: 406, keep: 6, withApplication: 6, saved: 4 });
    const section = within(await screen.findByRole('region', { name: 'Postings' }));

    await user.click(await section.findByRole('button', { name: 'Delete 406 postings' }));
    await user.click(section.getByRole('button', { name: 'Yes, delete 406 postings' }));

    expect(await screen.findByText('Deleted 406 postings. Backup sieve-20261125-200000.db holds the earlier data.')).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
    expect(posts()[0]!.body).toEqual({ delete: 406, saved: 4 });
    expect(await section.findByText('6 postings are stored. Each has an application, so none can be deleted.')).toBeInTheDocument();
    expect(section.getByRole('button', { name: 'Delete postings' })).toBeDisabled();
  });

  it('deletes nothing when the postings changed after the page counted them, and shows the new counts', async () => {
    const { user, posts, server } = setupClear({ delete: 406, keep: 6, withApplication: 6, saved: 4 });
    const section = within(await screen.findByRole('region', { name: 'Postings' }));

    await user.click(await section.findByRole('button', { name: 'Delete 406 postings' }));
    // A fetch adds postings while the confirmation is open.
    server.preview = { delete: 410, keep: 6, withApplication: 6, saved: 4 };
    await user.click(section.getByRole('button', { name: 'Yes, delete 406 postings' }));

    expect(await screen.findByText('The postings changed after the page counted them. Check the new counts and delete again.')).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
    expect(await section.findByRole('button', { name: 'Delete 410 postings' })).toBeEnabled();
  });

  it('names the other listings of applied jobs apart from the postings with an application', async () => {
    setupClear({ delete: 20, keep: 3, withApplication: 2, saved: 0 });
    const section = within(await screen.findByRole('region', { name: 'Postings' }));

    expect(
      await section.findByText(
        '23 postings are stored. 2 have an application, and 1 is another listing of a job you applied to. These stay when you delete the others.',
      ),
    ).toBeInTheDocument();
  });

  it('disables the button while a fetch run is active and says why', async () => {
    setupClear({ delete: 10, keep: 0, withApplication: 0, saved: 0 }, { ...STATUS, activeRunId: 3 });
    const section = within(await screen.findByRole('region', { name: 'Postings' }));

    expect(await section.findByText('10 postings are stored.')).toBeInTheDocument();
    await waitFor(() => expect(section.getByRole('button', { name: 'Delete 10 postings' })).toBeDisabled());
    expect(section.getByText('A fetch is running. Delete the postings when it ends.')).toBeInTheDocument();
  });
});

describe('schedule and account', () => {
  beforeEach(() => resetToastsForTests());
  afterEach(() => {
    vi.unstubAllGlobals();
    resetToastsForTests();
  });

  /** Opens the settings page with a stored schedule that the PUT changes, and with or without a password. */
  function setupSchedule(paused: boolean, password = false) {
    const server = { schedule: { intervalHours: 6, paused, nextRunAt: paused ? null : '2026-11-26T18:00:00Z' } };
    let signedIn = true;
    const api = mockApi({
      'GET /api/auth/me': () => ({ authRequired: password, authenticated: signedIn }),
      'POST /api/auth/logout': () => {
        signedIn = false;
        return { ok: true };
      },
      'GET /api/status': () => ({ ...STATUS, authRequired: password }),
      'GET /api/schedule': () => server.schedule,
      'PUT /api/schedule': (call) => {
        server.schedule = { ...server.schedule, ...(call.body as object) };
        return server.schedule;
      },
    });
    const user = userEvent.setup();
    renderApp('/settings');
    const puts = () => api.calls.filter((c) => c.method === 'PUT' && c.path === '/api/schedule').map((c) => c.body);
    const logouts = () => api.calls.filter((c) => c.method === 'POST' && c.path === '/api/auth/logout').length;
    return { user, puts, logouts };
  }

  it('shows "Fetch on a schedule" on while the schedule runs, and stores paused when the user turns it off', async () => {
    const { user, puts } = setupSchedule(false);
    const section = within(await screen.findByRole('region', { name: 'Schedule' }));
    const toggle = await section.findByRole('switch', { name: /^Fetch on a schedule/ });
    expect(toggle).toHaveAttribute('aria-checked', 'true');

    await user.click(toggle);
    await waitFor(() => expect(puts()).toEqual([{ paused: true }]));
    expect(await section.findByText('Scheduled fetching is paused.')).toBeInTheDocument();
    expect(section.getByRole('switch', { name: /^Fetch on a schedule/ })).toHaveAttribute('aria-checked', 'false');
  });

  it('shows "Fetch on a schedule" off while the schedule is paused, and stores not paused when the user turns it on', async () => {
    const { user, puts } = setupSchedule(true);
    const section = within(await screen.findByRole('region', { name: 'Schedule' }));
    const toggle = await section.findByRole('switch', { name: /^Fetch on a schedule/ });
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    await user.click(toggle);
    await waitFor(() => expect(puts()).toEqual([{ paused: false }]));
    expect(await section.findByRole('switch', { name: /^Fetch on a schedule/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('has an Account section with "Log out" when a password is set, and it logs out', async () => {
    mockMedia({ coarse: true, width: 430 });
    const { user, logouts } = setupSchedule(false, true);
    const account = within(await screen.findByRole('region', { name: 'Account' }));
    expect(screen.getByRole('navigation', { name: 'Settings sections' })).toHaveTextContent('Account');
    expect(document.title).toBe('Settings · sieve');
    await user.click(account.getByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(logouts()).toBe(1));
    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
  });

  it('has no Account section when no password is set', async () => {
    mockMedia({ coarse: true, width: 430 });
    setupSchedule(false, false);
    await screen.findByRole('region', { name: 'Schedule' });
    expect(screen.queryByRole('region', { name: 'Account' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Settings sections' })).not.toHaveTextContent('Account');
  });
});
