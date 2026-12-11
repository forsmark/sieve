import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ApplicationDto } from '../../../../shared/api';
import { STATUS, mockApi, renderApp } from '../../test-utils';
import { resetToastsForTests } from '../../lib/toast';
import { resetNotesDraftsForTests } from './notes';
import { mockHomeScreenApp } from '../../test/homeScreen';

function app(id: string, stage: ApplicationDto['stage']): ApplicationDto {
  return {
    postingId: id,
    stage,
    notes: null,
    interviewAt: null,
    appliedAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-01T10:00:00Z',
    snapshot: { title: `Role ${id}`, company: 'Acme', location: null, url: 'https://x', description: 'Stored text.', facts: null },
    linkStatus: 'active',
    totalScore: 80,
  };
}

function column(name: string): HTMLElement {
  return screen.getByRole('region', { name: new RegExp(`^${name},`) });
}

const base = {
  'GET /api/auth/me': () => ({ authRequired: false, authenticated: true }),
  'GET /api/status': () => STATUS,
};

describe('application board', () => {
  afterEach(async () => {
    // The panel stores open notes as it unmounts, so it unmounts while the mocked server still answers.
    cleanup();
    await new Promise((r) => setTimeout(r, 0));
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetToastsForTests();
    resetNotesDraftsForTests();
  });

  it('moves a card with the stage menu and with a drop', async () => {
    // The mock server stores the stage, so a reload of the list shows what the server holds.
    let stored: ApplicationDto['stage'] = 'applied';
    const api = mockApi({
      ...base,
      'GET /api/applications': () => [app('1', stored)],
      'PATCH /api/applications/1': (c) => {
        stored = (c.body as { stage: ApplicationDto['stage'] }).stage;
        return app('1', stored);
      },
    });
    const patches = () => api.calls.filter((c) => c.method === 'PATCH' && c.path === '/api/applications/1');
    const user = userEvent.setup();
    const { unmount } = renderApp('/board');
    await screen.findByText('Role 1');
    await user.selectOptions(screen.getByLabelText('Stage of Role 1'), 'interview');
    await waitFor(() => expect(within(column('Interview')).getByText('Role 1')).toBeInTheDocument());
    expect(api.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ stage: 'interview' });

    const data = { getData: () => '1', setData: () => {}, dropEffect: 'move', effectAllowed: 'move' };
    fireEvent.drop(column('Offer'), { dataTransfer: data });
    await waitFor(() => expect(within(column('Offer')).getByText('Role 1')).toBeInTheDocument());
    await waitFor(() => expect(patches()).toHaveLength(2));
    expect(patches()[1]!.body).toEqual({ stage: 'offer' });

    // A reload: the page starts again and reads the applications from the server.
    unmount();
    const lists = () => api.calls.filter((c) => c.method === 'GET' && c.path === '/api/applications').length;
    const before = lists();
    renderApp('/board');
    await screen.findByText('Role 1');
    expect(lists()).toBe(before + 1);
    expect(within(column('Offer')).getByText('Role 1')).toBeInTheDocument();
    expect(within(column('Applied')).queryByText('Role 1')).not.toBeInTheDocument();
    expect(within(column('Interview')).queryByText('Role 1')).not.toBeInTheDocument();
  });

  it('shows the interview date on the card', async () => {
    const interviewAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
    mockApi({
      ...base,
      'GET /api/applications': () => [{ ...app('1', 'interview'), interviewAt }, app('2', 'interview')],
    });
    renderApp('/board');
    const title = await screen.findByText('Role 1');
    const cards = within(column('Interview')).getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    const card = cards.find((c) => c.contains(title))!;
    const date = new Date(interviewAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }).replace(/\s+/g, ' ');
    expect(within(card).getByText(`Interview ${date}`)).toBeInTheDocument();
    expect(within(card).queryByText(/Interview was/)).not.toBeInTheDocument();
    // A card without an interview date shows none.
    const other = cards.find((c) => !c.contains(title))!;
    expect(within(other).getByText('Role 2')).toBeInTheDocument();
    expect(within(other).queryByText(/^Interview (was )?\S/)).not.toBeInTheDocument();
  });

  it('opens a LinkedIn posting in the LinkedIn app from Open posting of the panel in the home-screen web app', async () => {
    mockHomeScreenApp();
    const linkedIn = app('1', 'applied');
    linkedIn.snapshot.url = 'https://dk.linkedin.com/jobs/view/software-engineer-at-nordea-4488881572';
    mockApi({ ...base, 'GET /api/applications': () => [linkedIn], 'GET /api/applications/1/events': () => [] });
    renderApp('/board?app=1');
    const panel = await screen.findByRole('complementary', { name: 'Application details' });
    const link = await within(panel).findByRole('link', { name: /^Open posting/ });
    expect(link).toHaveAttribute('href', 'linkedin://job/4488881572');
    expect(link).not.toHaveAttribute('target');
    expect(link).toHaveAccessibleName('Open posting (opens in the LinkedIn app)');
  });

  it('sets an interview date in the panel and shows it on the card', async () => {
    let stored = app('1', 'interview');
    const api = mockApi({
      ...base,
      'GET /api/applications': () => [stored],
      'GET /api/applications/1/events': () => [],
      'PATCH /api/applications/1': (c) => {
        stored = { ...stored, ...(c.body as Partial<ApplicationDto>) };
        return stored;
      },
    });
    renderApp('/board?app=1');
    const panel = await screen.findByRole('complementary', { name: 'Application details' });
    const when = new Date(Date.now() + 14 * 86_400_000);
    when.setHours(10, 30, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    const local = `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}T10:30`;
    // The date stores as it changes, without a save button.
    expect(within(panel).queryByRole('button', { name: 'Save date' })).not.toBeInTheDocument();
    fireEvent.change(await within(panel).findByLabelText('Interview date and time'), { target: { value: local } });
    await waitFor(() => expect(api.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ interviewAt: when.toISOString() }));
    expect(await within(panel).findByText('Saved')).toBeInTheDocument();
    const card = within(column('Interview')).getByRole('listitem');
    const date = when.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }).replace(/\s+/g, ' ');
    await waitFor(() => expect(within(card).getByText(`Interview ${date}`)).toBeInTheDocument());
  });

  it('stores no half-typed year while the user types a year into a filled date, and stores what is left on blur', async () => {
    let stored: ApplicationDto = { ...app('1', 'interview'), interviewAt: new Date(2026, 11, 10, 10, 30).toISOString() };
    const api = mockApi({
      ...base,
      'GET /api/applications': () => [stored],
      'GET /api/applications/1/events': () => [],
      'PATCH /api/applications/1': (c) => {
        stored = { ...stored, ...(c.body as Partial<ApplicationDto>) };
        return stored;
      },
    });
    const patches = () => api.calls.filter((c) => c.method === 'PATCH').map((c) => c.body);
    renderApp('/board?app=1');
    const panel = await screen.findByRole('complementary', { name: 'Application details' });
    const field = await within(panel).findByLabelText('Interview date and time');
    expect(field).toHaveValue('2026-12-10T10:30');

    // The browser's year segment takes one digit after the other.
    for (const year of ['0002', '0020', '0202']) fireEvent.change(field, { target: { value: `${year}-12-10T10:30` } });
    await new Promise((r) => setTimeout(r, 20));
    expect(patches()).toEqual([]);

    fireEvent.change(field, { target: { value: '2027-12-10T10:30' } });
    await waitFor(() => expect(patches()).toEqual([{ interviewAt: new Date(2027, 11, 10, 10, 30).toISOString() }]));

    // A year the user leaves as it is still stores when the field loses focus.
    fireEvent.change(field, { target: { value: '0202-12-10T10:30' } });
    fireEvent.blur(field);
    await waitFor(() => expect(patches()).toHaveLength(2));
    expect(patches()[1]).toEqual({ interviewAt: new Date('0202-12-10T10:30').toISOString() });
  });

  it('removes an application from the panel after the confirmation, and the panel closes', async () => {
    let apps = [app('1', 'applied'), app('2', 'interview')];
    const api = mockApi({
      ...base,
      'GET /api/applications': () => apps,
      'GET /api/applications/1/events': () => [],
      'DELETE /api/applications/1': () => {
        apps = apps.filter((a) => a.postingId !== '1');
        return { ok: true };
      },
    });
    const user = userEvent.setup();
    renderApp('/board?app=1');
    const panel = await screen.findByRole('complementary', { name: 'Application details' });
    await user.click(await within(panel).findByRole('button', { name: 'Remove application' }));
    expect(api.calls.some((c) => c.method === 'DELETE')).toBe(false);
    await user.click(within(panel).getByRole('button', { name: 'Yes, remove it' }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Application details' })).not.toBeInTheDocument());
    expect(screen.queryByText('This application does not exist.')).not.toBeInTheDocument();
    await waitFor(() => expect(within(column('Applied')).queryByRole('listitem')).not.toBeInTheDocument());
    expect(await screen.findByText('Application removed. The posting is saved in the job list.')).toBeInTheDocument();
  });

  it('stores the notes when the user leaves the field, and shows them when the application is opened again', async () => {
    let stored = app('1', 'applied');
    const api = mockApi({
      ...base,
      'GET /api/applications': () => [stored],
      'GET /api/applications/1/events': () => [],
      'PATCH /api/applications/1': (c) => {
        stored = { ...stored, ...(c.body as Partial<ApplicationDto>) };
        return stored;
      },
    });
    const user = userEvent.setup();
    const { unmount } = renderApp('/board?app=1');
    const panel = await screen.findByRole('complementary', { name: 'Application details' });
    const notes = await within(panel).findByLabelText('Notes');
    expect(notes).toHaveValue('');
    expect(within(panel).queryByRole('button', { name: 'Save notes' })).not.toBeInTheDocument();
    await user.type(notes, 'Call with Mia on Friday.');
    expect(api.calls.some((c) => c.method === 'PATCH')).toBe(false);
    await user.tab();
    await waitFor(() => expect(api.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ notes: 'Call with Mia on Friday.' }));
    expect(await within(panel).findByText('Saved')).toBeInTheDocument();

    // The page starts again and the panel reads the notes from the server.
    unmount();
    renderApp('/board?app=1');
    const again = await screen.findByRole('complementary', { name: 'Application details' });
    expect(await within(again).findByLabelText('Notes')).toHaveValue('Call with Mia on Friday.');
  });

  it('says "Saving…" while the notes are stored and "Saved" after', async () => {
    let answer: (r: Response) => void = () => {};
    mockApi({
      ...base,
      'GET /api/applications': () => [app('1', 'applied')],
      'GET /api/applications/1/events': () => [],
      'PATCH /api/applications/1': () => new Promise<Response>((resolve) => (answer = resolve)),
    });
    const user = userEvent.setup();
    renderApp('/board?app=1');
    const panel = await screen.findByRole('complementary', { name: 'Application details' });
    await user.type(await within(panel).findByLabelText('Notes'), 'Ask about the team.');
    await user.tab();
    expect(await within(panel).findByText('Saving…')).toBeInTheDocument();
    answer(Response.json({ ...app('1', 'applied'), notes: 'Ask about the team.' }));
    expect(await within(panel).findByText('Saved')).toBeInTheDocument();
    expect(within(panel).queryByText('Saving…')).not.toBeInTheDocument();
    // A new change is not saved yet, so the caption goes.
    await user.type(within(panel).getByLabelText('Notes'), ' And the salary.');
    expect(within(panel).queryByText('Saved')).not.toBeInTheDocument();
  });

  it('stores the notes when the application closes while the user is still typing', async () => {
    let stored = app('1', 'applied');
    const api = mockApi({
      ...base,
      'GET /api/applications': () => [stored],
      'GET /api/applications/1/events': () => [],
      'PATCH /api/applications/1': (c) => {
        stored = { ...stored, ...(c.body as Partial<ApplicationDto>) };
        return stored;
      },
    });
    const patches = () => api.calls.filter((c) => c.method === 'PATCH');
    const user = userEvent.setup();
    const { history } = renderApp('/board?app=1');
    let panel = await screen.findByRole('complementary', { name: 'Application details' });
    const notes = await within(panel).findByLabelText('Notes');
    await user.type(notes, 'Second round next week.');
    expect(notes).toHaveFocus();
    // A tap on Close that does not move the focus out of the field first.
    fireEvent.click(within(panel).getByRole('button', { name: /Close/ }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Application details' })).not.toBeInTheDocument());
    await waitFor(() => expect(patches()).toHaveLength(1));
    expect(patches()[0]!.body).toEqual({ notes: 'Second round next week.' });

    // The back gesture leaves the panel without Close: the unmount stores the notes.
    act(() => history.push('/board?app=1'));
    panel = await screen.findByRole('complementary', { name: 'Application details' });
    expect(within(panel).getByLabelText('Notes')).toHaveValue('Second round next week.');
    await user.type(within(panel).getByLabelText('Notes'), ' Bring the portfolio.');
    act(() => history.push('/board'));
    await waitFor(() => expect(patches()).toHaveLength(2));
    expect(patches()[1]!.body).toEqual({ notes: 'Second round next week. Bring the portfolio.' });
  });

  it('stores the notes when the page is hidden or left', async () => {
    let stored = app('1', 'applied');
    const api = mockApi({
      ...base,
      'GET /api/applications': () => [stored],
      'GET /api/applications/1/events': () => [],
      'PATCH /api/applications/1': (c) => {
        stored = { ...stored, ...(c.body as Partial<ApplicationDto>) };
        return stored;
      },
    });
    const patches = () => api.calls.filter((c) => c.method === 'PATCH');
    const user = userEvent.setup();
    renderApp('/board?app=1');
    const panel = await screen.findByRole('complementary', { name: 'Application details' });
    const notes = await within(panel).findByLabelText('Notes');
    await user.type(notes, 'Draft one.');
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    visibility.mockRestore();
    await waitFor(() => expect(patches()).toHaveLength(1));
    expect(patches()[0]!.body).toEqual({ notes: 'Draft one.' });

    await user.type(notes, ' Draft two.');
    act(() => void window.dispatchEvent(new Event('pagehide')));
    await waitFor(() => expect(patches()).toHaveLength(2));
    expect(patches()[1]!.body).toEqual({ notes: 'Draft one. Draft two.' });
  });

  it('sends no request when the application closes with unchanged notes', async () => {
    const api = mockApi({
      ...base,
      'GET /api/applications': () => [{ ...app('1', 'applied'), notes: 'Kept as is.' }],
      'GET /api/applications/1/events': () => [],
    });
    const user = userEvent.setup();
    const { history } = renderApp('/board?app=1');
    const panel = await screen.findByRole('complementary', { name: 'Application details' });
    const notes = await within(panel).findByLabelText('Notes');
    await user.click(notes);
    await user.tab();
    // A text typed and taken back is unchanged too.
    await user.type(notes, 'x');
    await user.keyboard('{Backspace}');
    await user.click(within(panel).getByRole('button', { name: /Close/ }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Application details' })).not.toBeInTheDocument());
    act(() => void window.dispatchEvent(new Event('pagehide')));
    act(() => history.push('/jobs'));
    await new Promise((r) => setTimeout(r, 20));
    expect(api.calls.filter((c) => c.method === 'PATCH')).toEqual([]);
  });

  it('reports a failed store of the notes and shows the typed notes when the application opens again', async () => {
    let stored = app('1', 'applied');
    let failing = true;
    const api = mockApi({
      ...base,
      'GET /api/applications': () => [stored],
      'GET /api/applications/1/events': () => [],
      'PATCH /api/applications/1': (c) => {
        if (failing) return new Response(JSON.stringify({ error: 'Disk full.' }), { status: 500 });
        stored = { ...stored, ...(c.body as Partial<ApplicationDto>) };
        return stored;
      },
    });
    const patches = () => api.calls.filter((c) => c.method === 'PATCH');
    const user = userEvent.setup();
    const { history, unmount } = renderApp('/board?app=1');
    let panel = await screen.findByRole('complementary', { name: 'Application details' });
    await user.type(await within(panel).findByLabelText('Notes'), 'Offer expected in May.');
    await user.tab();
    const error = await screen.findByRole('alert');
    expect(error).toHaveTextContent('The notes were not saved.');
    expect(error).toHaveTextContent('Your text is kept, and leaving the field tries again.');
    expect(error).toHaveTextContent('Disk full.');
    expect(within(panel).queryByText('Saved')).not.toBeInTheDocument();

    // Closed and opened again: the typed notes come back, not the stored empty ones.
    await user.click(within(panel).getByRole('button', { name: /Close/ }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Application details' })).not.toBeInTheDocument());
    act(() => history.push('/board?app=1'));
    panel = await screen.findByRole('complementary', { name: 'Application details' });
    expect(within(panel).getByLabelText('Notes')).toHaveValue('Offer expected in May.');

    // The next chance stores them, and the draft goes once the store succeeds.
    failing = false;
    const before = patches().length;
    await user.click(within(panel).getByLabelText('Notes'));
    await user.tab();
    await waitFor(() => expect(patches()).toHaveLength(before + 1));
    expect(patches().at(-1)!.body).toEqual({ notes: 'Offer expected in May.' });
    expect(await within(panel).findByText('Saved')).toBeInTheDocument();
    unmount();
    stored = { ...stored, notes: 'Changed on another device.' };
    renderApp('/board?app=1');
    const again = await screen.findByRole('complementary', { name: 'Application details' });
    expect(await within(again).findByLabelText('Notes')).toHaveValue('Changed on another device.');
  });

  it('shows the stage history of an application in time order', async () => {
    mockApi({
      ...base,
      'GET /api/applications': () => [app('1', 'offer')],
      'GET /api/applications/1/events': () => [
        { id: 1, fromStage: null, toStage: 'applied', createdAt: '2026-11-01T10:00:00Z' },
        { id: 2, fromStage: 'applied', toStage: 'interview', createdAt: '2026-11-05T09:00:00Z' },
        { id: 3, fromStage: 'interview', toStage: 'offer', createdAt: '2026-11-12T15:00:00Z' },
      ],
    });
    renderApp('/board?app=1');
    const panel = await screen.findByRole('complementary', { name: 'Application details' });
    const heading = await within(panel).findByRole('heading', { name: 'Stage history' });
    const history = heading.parentElement!;
    const items = await within(history).findAllByRole('listitem');
    const at = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    expect(items.map((li) => li.textContent?.replace(/\s+/g, ' '))).toEqual(
      [
        `${at('2026-11-01T10:00:00Z')}Created in Applied`,
        `${at('2026-11-05T09:00:00Z')}Applied to Interview`,
        `${at('2026-11-12T15:00:00Z')}Interview to Offer`,
      ].map((t) => t.replace(/\s+/g, ' ')),
    );
  });

  it('returns the card to its column and reports the error when the move fails', async () => {
    mockApi({
      ...base,
      'GET /api/applications': () => [app('1', 'applied')],
      'PATCH /api/applications/1': () => new Response(JSON.stringify({ error: 'Disk full.' }), { status: 500 }),
    });
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    await user.selectOptions(screen.getByLabelText('Stage of Role 1'), 'offer');
    expect(await screen.findByText(/Disk full/)).toBeInTheDocument();
    await waitFor(() => expect(within(column('Applied')).getByText('Role 1')).toBeInTheDocument());
    // A move that did not happen has nothing to undo.
    expect(screen.queryByText(/^Moved to/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });

  /** A server that keeps the stage of application 1 and records each change, as the real one does. */
  function stageServer(failUndo = false) {
    let stored = app('1', 'applied');
    const history: Array<{ id: number; fromStage: string | null; toStage: string; createdAt: string }> = [
      { id: 1, fromStage: null, toStage: 'applied', createdAt: '2026-11-01T10:00:00Z' },
    ];
    const api = mockApi({
      ...base,
      'GET /api/applications': () => [stored],
      'GET /api/applications/1/events': () => history,
      'PATCH /api/applications/1': (c) => {
        const { stage } = c.body as { stage: ApplicationDto['stage'] };
        if (failUndo && history.length > 1) return new Response(JSON.stringify({ error: 'Disk full.' }), { status: 500 });
        history.push({ id: history.length + 1, fromStage: stored.stage, toStage: stage, createdAt: `2026-11-0${history.length + 1}T10:00:00Z` });
        stored = { ...stored, stage };
        return stored;
      },
    });
    return { api, patches: () => api.calls.filter((c) => c.method === 'PATCH').map((c) => c.body) };
  }

  it('names the new stage and offers undo after a move by menu, by drag and by keyboard', async () => {
    const { patches } = stageServer();
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');

    await user.selectOptions(screen.getByLabelText('Stage of Role 1'), 'offer');
    const byMenu = await screen.findByText('Moved to Offer.');
    expect(within(byMenu.closest('[role="status"]')!).getByRole('button', { name: 'Undo' })).toBeInTheDocument();

    const data = { getData: () => '1', setData: () => {}, dropEffect: 'move', effectAllowed: 'move' };
    fireEvent.drop(column('Interview'), { dataTransfer: data });
    const byDrag = await screen.findByText('Moved to Interview.');
    expect(within(byDrag.closest('[role="status"]')!).getByRole('button', { name: 'Undo' })).toBeInTheDocument();

    within(column('Interview'))
      .getByRole('button', { name: /Role 1/ })
      .focus();
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    const byKey = await screen.findByText('Moved to Applied.');
    expect(within(byKey.closest('[role="status"]')!).getByRole('button', { name: 'Undo' })).toBeInTheDocument();
    expect(patches()).toEqual([{ stage: 'offer' }, { stage: 'interview' }, { stage: 'applied' }]);
  });

  it('keeps the focus on the card through a sequence of keyboard moves', async () => {
    const { patches } = stageServer();
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    const card = (stage: string) => within(column(stage)).getByRole('button', { name: /Role 1/ });
    card('Applied').focus();

    // The card moves to a column of its own, so the focus has to follow it there, and not stay on the card that fades out.
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(card('Interview')).toHaveFocus());
    // The whole card scrolls into view: where the board scrolls sideways, the focus alone leaves a card half in view.
    expect(scrolled.mock.contexts).toContain(card('Interview').closest('[draggable]'));
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(card('Offer')).toHaveFocus());
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    await waitFor(() => expect(card('Interview')).toHaveFocus());
    expect(patches()).toEqual([{ stage: 'interview' }, { stage: 'offer' }, { stage: 'interview' }]);
    // The toasts of the moves are there, and the focus did not go into one. The first and the last move both went to Interview.
    expect(await screen.findAllByText('Moved to Interview.')).toHaveLength(2);
    expect(screen.getByText('Moved to Offer.')).toBeInTheDocument();
    expect(card('Interview')).toHaveFocus();

    // The undo of the last keyboard move still moves the card back.
    const undos = screen.getAllByRole('button', { name: 'Undo' });
    await user.click(undos[undos.length - 1]!);
    await waitFor(() => expect(card('Offer')).toBeInTheDocument());
    expect(patches()).toEqual([{ stage: 'interview' }, { stage: 'offer' }, { stage: 'interview' }, { stage: 'offer' }]);
  });

  it('keeps the focus on the card when a keyboard move fails and the card returns to its column', async () => {
    // The server answers once the card shows in its new column, as a real one does after a round trip.
    let answer!: () => void;
    const answered = new Promise<void>((r) => (answer = r));
    mockApi({
      ...base,
      'GET /api/applications': () => [app('1', 'applied')],
      'PATCH /api/applications/1': async () => {
        await answered;
        return new Response(JSON.stringify({ error: 'Disk full.' }), { status: 500 });
      },
    });
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    const card = (stage: string) => within(column(stage)).getByRole('button', { name: /Role 1/ });
    card('Applied').focus();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(card('Interview')).toHaveFocus());
    answer();
    expect(await screen.findByText(/Disk full/)).toBeInTheDocument();
    await waitFor(() => expect(card('Applied')).toHaveFocus());
    // A card that faded out of another column takes no focus with it.
    await waitFor(() => expect(within(column('Interview')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });
    expect(card('Applied')).toHaveFocus();
    expect(screen.queryByText(/^Moved to/)).not.toBeInTheDocument();
  });

  it('keeps the focus on the card when the first of two quick keyboard moves fails after the second has landed', async () => {
    // The first move waits for its answer. The second goes through at once.
    let answer!: () => void;
    const answered = new Promise<void>((r) => (answer = r));
    let first = true;
    mockApi({
      ...base,
      'GET /api/applications': () => [app('1', 'applied')],
      'PATCH /api/applications/1': async (c) => {
        if (first) {
          first = false;
          await answered;
          return new Response(JSON.stringify({ error: 'Disk full.' }), { status: 500 });
        }
        return app('1', (c.body as { stage: ApplicationDto['stage'] }).stage);
      },
    });
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    const card = (stage: string) => within(column(stage)).getByRole('button', { name: /Role 1/ });
    card('Applied').focus();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(card('Interview')).toHaveFocus());
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await screen.findByText('Moved to Offer.');
    await waitFor(() => expect(card('Offer')).toHaveFocus());

    // The failure rolls the list back to before the first move, so the card ends up in Applied.
    answer();
    expect(await screen.findByText(/Disk full/)).toBeInTheDocument();
    await waitFor(() => expect(card('Applied')).toHaveFocus());
    await waitFor(() => expect(within(column('Offer')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });
    expect(card('Applied')).toHaveFocus();
  });

  it('shows the stage the server holds when the first of two quick keyboard moves fails, and keeps the focus on the card', async () => {
    // The server stores what it accepts. The first move waits and fails, the second is stored at once.
    let stored: ApplicationDto['stage'] = 'applied';
    let answer!: () => void;
    const answered = new Promise<void>((r) => (answer = r));
    let first = true;
    const api = mockApi({
      ...base,
      'GET /api/applications': () => [app('1', stored)],
      'GET /api/applications/1/events': () => [],
      'PATCH /api/applications/1': async (c) => {
        if (first) {
          first = false;
          await answered;
          return new Response(JSON.stringify({ error: 'Disk full.' }), { status: 500 });
        }
        stored = (c.body as { stage: ApplicationDto['stage'] }).stage;
        return app('1', stored);
      },
    });
    const lists = () => api.calls.filter((c) => c.method === 'GET' && c.path === '/api/applications').length;
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    const card = (stage: string) => within(column(stage)).getByRole('button', { name: /Role 1/ });
    card('Applied').focus();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(card('Interview')).toHaveFocus());
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await screen.findByText('Moved to Offer.');
    expect(stored).toBe('offer');
    const before = lists();

    answer();
    expect(await screen.findByText(/Disk full/)).toBeInTheDocument();
    // The failure reads the list again, and the card ends up where the server holds it, with the focus.
    await waitFor(() => expect(lists()).toBeGreaterThan(before));
    await waitFor(() => expect(card('Offer')).toHaveFocus());
    // The copies in the other columns fade out, and the focus stays in Offer.
    await waitFor(
      () => {
        expect(within(column('Applied')).queryByText('Role 1')).not.toBeInTheDocument();
        expect(within(column('Interview')).queryByText('Role 1')).not.toBeInTheDocument();
      },
      { timeout: 3000 },
    );
    expect(card('Offer')).toHaveFocus();
  });

  /**
   * A server with two applications that keeps their stages. A held PATCH waits for its gate, and a failing one answers 500.
   * While `holdLists` is on, a GET of the list reads the stages when it arrives and answers when `releaseLists` runs.
   */
  function gatedServer() {
    const stored: Record<string, ApplicationDto['stage']> = { '1': 'applied', '2': 'interview' };
    const held: Record<string, Array<{ fail: boolean; gate: Promise<void>; release: () => void }>> = { '1': [], '2': [] };
    let holdLists = false;
    let releaseLists!: () => void;
    const listsGate = new Promise<void>((r) => (releaseLists = r));
    let listsAnswered = 0;
    const list = () => [app('1', stored['1']!), app('2', stored['2']!)];
    const patch = (id: '1' | '2') => async (c: { body: unknown }) => {
      const hold = held[id]!.shift();
      if (hold) await hold.gate;
      if (hold?.fail) return new Response(JSON.stringify({ error: 'Disk full.' }), { status: 500 });
      stored[id] = (c.body as { stage: ApplicationDto['stage'] }).stage;
      return app(id, stored[id]!);
    };
    const api = mockApi({
      ...base,
      'GET /api/applications': async () => {
        const answer = list();
        if (holdLists) await listsGate;
        listsAnswered++;
        return answer;
      },
      'PATCH /api/applications/1': patch('1'),
      'PATCH /api/applications/2': patch('2'),
    });
    return {
      stored,
      /** Holds the next PATCH of `id`. The returned function lets it through. */
      hold(id: '1' | '2', fail: boolean) {
        let release!: () => void;
        const gate = new Promise<void>((r) => (release = r));
        held[id]!.push({ fail, gate, release });
        return release;
      },
      holdLists() {
        holdLists = true;
      },
      releaseLists: () => releaseLists(),
      listsAsked: () => api.calls.filter((c) => c.method === 'GET' && c.path === '/api/applications').length,
      listsAnswered: () => listsAnswered,
    };
  }

  it('keeps the move of another card that is still on its way when a move fails', async () => {
    const server = gatedServer();
    renderApp('/board');
    await screen.findByText('Role 1');
    const asked = server.listsAsked();
    const failX = server.hold('1', true);
    const landY = server.hold('2', false);
    fireEvent.change(screen.getByLabelText('Stage of Role 1'), { target: { value: 'interview' } });
    fireEvent.change(screen.getByLabelText('Stage of Role 2'), { target: { value: 'offer' } });
    await waitFor(() => expect(within(column('Offer')).getByText('Role 2')).toBeInTheDocument());

    // X fails while Y is still on its way. A list read now would still find Y in Interview.
    server.holdLists();
    failX();
    expect(await screen.findByText(/Disk full/)).toBeInTheDocument();
    await waitFor(() => expect(within(column('Applied')).getByText('Role 1')).toBeInTheDocument());
    expect(within(column('Offer')).getByText('Role 2')).toBeInTheDocument();
    landY();
    await screen.findByText('Moved to Offer.');
    expect(server.stored).toEqual({ '1': 'applied', '2': 'offer' });
    server.releaseLists();

    // The board reads the list again once no move is on its way, and shows what the server holds.
    await waitFor(() => expect(server.listsAsked()).toBeGreaterThan(asked));
    await waitFor(() => expect(server.listsAnswered()).toBe(server.listsAsked()));
    await waitFor(
      () => {
        expect(within(column('Interview')).queryByText('Role 1')).not.toBeInTheDocument();
        expect(within(column('Interview')).queryByText('Role 2')).not.toBeInTheDocument();
      },
      { timeout: 3000 },
    );
    expect(within(column('Applied')).getByText('Role 1')).toBeInTheDocument();
    expect(within(column('Offer')).getByText('Role 2')).toBeInTheDocument();
  });

  it('reads the list again when a later move cancels the read that followed a failed move', async () => {
    const server = gatedServer();
    renderApp('/board');
    await screen.findByText('Role 1');
    // Two quick moves of card 1. The first waits and fails, the second is stored at once.
    const failFirst = server.hold('1', true);
    fireEvent.change(screen.getByLabelText('Stage of Role 1'), { target: { value: 'interview' } });
    await waitFor(() => expect(within(column('Interview')).getByText('Role 1')).toBeInTheDocument());
    fireEvent.change(within(column('Interview')).getByLabelText('Stage of Role 1'), { target: { value: 'offer' } });
    await screen.findByText('Moved to Offer.');
    expect(server.stored['1']).toBe('offer');

    // The failure rolls card 1 back to Applied, and the list read after it waits.
    server.holdLists();
    failFirst();
    expect(await screen.findByText(/Disk full/)).toBeInTheDocument();
    // A move of card 2 starts while that read waits, and cancels it.
    fireEvent.change(screen.getByLabelText('Stage of Role 2'), { target: { value: 'rejected' } });
    await screen.findByText('Moved to Rejected.');
    server.releaseLists();

    // The board still ends up where the server holds card 1.
    await waitFor(() => expect(within(column('Offer')).getByText('Role 1')).toBeInTheDocument());
    await waitFor(() => expect(within(column('Applied')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });
    expect(within(column('Offer')).getByText('Role 1')).toBeInTheDocument();
    expect(within(column('Rejected')).getByText('Role 2')).toBeInTheDocument();
  });

  it('takes no focus back to the card when a keyboard move fails after the user has left the card', async () => {
    let answer!: () => void;
    const answered = new Promise<void>((r) => (answer = r));
    mockApi({
      ...base,
      'GET /api/applications': () => [app('1', 'applied')],
      'PATCH /api/applications/1': async () => {
        await answered;
        return new Response(JSON.stringify({ error: 'Disk full.' }), { status: 500 });
      },
    });
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    const card = (stage: string) => within(column(stage)).getByRole('button', { name: /Role 1/ });
    card('Applied').focus();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(card('Interview')).toHaveFocus());

    // A click on empty page space leaves the focus on the page itself.
    await user.click(screen.getByRole('heading', { level: 1, name: 'Board' }));
    expect(document.body).toHaveFocus();
    answer();
    expect(await screen.findByText(/Disk full/)).toBeInTheDocument();
    await waitFor(() => expect(within(column('Applied')).getByText('Role 1')).toBeInTheDocument());
    await waitFor(() => expect(within(column('Interview')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });
    expect(card('Applied')).not.toHaveFocus();
    expect(document.body).toHaveFocus();
  });

  it('moves the focus to the stage menu of the card in its new column after a move with the menu, and scrolls the card into view', async () => {
    const { patches } = stageServer();
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    const menu = (stage: string) => within(column(stage)).getByLabelText('Stage of Role 1');

    // The card moves to a column of its own, so the focus goes to the menu there, not to the menu that fades out.
    await user.selectOptions(menu('Applied'), 'offer');
    await waitFor(() => expect(menu('Offer')).toHaveFocus());
    // The whole card that holds the menu scrolls into view, as on a phone the columns stack.
    const card = menu('Offer').closest('[draggable]');
    expect(scrolled.mock.contexts).toContain(card);
    expect(scrolled).toHaveBeenLastCalledWith({ block: 'nearest' });
    await waitFor(() => expect(within(column('Applied')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });
    expect(menu('Offer')).toHaveFocus();

    // A second move with the menu in the new column does the same.
    await user.selectOptions(menu('Offer'), 'interview');
    await waitFor(() => expect(menu('Interview')).toHaveFocus());
    await waitFor(() => expect(within(column('Offer')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });
    expect(menu('Interview')).toHaveFocus();
    expect(patches()).toEqual([{ stage: 'offer' }, { stage: 'interview' }]);
    // The message of the move shows, and the focus did not go into it.
    expect(screen.getByText('Moved to Interview.')).toBeInTheDocument();
  });

  it('moves the focus to the stage menu in the earlier column when a move with the menu fails and the card returns', async () => {
    let answer!: () => void;
    const answered = new Promise<void>((r) => (answer = r));
    mockApi({
      ...base,
      'GET /api/applications': () => [app('1', 'applied')],
      'PATCH /api/applications/1': async () => {
        await answered;
        return new Response(JSON.stringify({ error: 'Disk full.' }), { status: 500 });
      },
    });
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    const menu = (stage: string) => within(column(stage)).getByLabelText('Stage of Role 1');
    await user.selectOptions(menu('Applied'), 'offer');
    await waitFor(() => expect(menu('Offer')).toHaveFocus());
    await waitFor(() => expect(within(column('Applied')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });

    answer();
    expect(await screen.findByText(/Disk full/)).toBeInTheDocument();
    await waitFor(() => expect(menu('Applied')).toHaveFocus());
    await waitFor(() => expect(within(column('Offer')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });
    expect(menu('Applied')).toHaveFocus();
  });

  /**
   * A server that lists the latest change first, as the real one does. Each PATCH stamps the time of the change. A held PATCH
   * waits for its gate, and a failing one answers 500. While `holdLists` is on, a GET of the list answers when it is released.
   */
  function sortingServer(initial: Array<[string, ApplicationDto['stage'], string]>) {
    const rows = new Map(initial.map(([id, stage, at]) => [id, { ...app(id, stage), updatedAt: at }]));
    let clock = Date.parse('2026-11-20T10:00:00Z');
    let patchGate: { fail: boolean; gate: Promise<void> } | null = null;
    let listGate: Promise<void> | null = null;
    const list = () => [...rows.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const routes: Parameters<typeof mockApi>[0] = {
      ...base,
      'GET /api/applications': async () => {
        if (listGate) await listGate;
        return list();
      },
    };
    for (const id of rows.keys()) {
      routes[`PATCH /api/applications/${id}`] = async (c) => {
        const hold = patchGate;
        patchGate = null;
        if (hold) await hold.gate;
        if (hold?.fail) return new Response(JSON.stringify({ error: 'Disk full.' }), { status: 500 });
        clock += 60_000;
        const row = { ...rows.get(id)!, stage: (c.body as { stage: ApplicationDto['stage'] }).stage, updatedAt: new Date(clock).toISOString() };
        rows.set(id, row);
        return row;
      };
    }
    mockApi(routes);
    return {
      /** Stamps a change of `id` on the server, as another device does, so the server lists it first. */
      touch(id: string) {
        clock += 60_000;
        rows.set(id, { ...rows.get(id)!, updatedAt: new Date(clock).toISOString() });
      },
      /** Holds the next PATCH. The returned function lets it through. */
      holdPatch(fail: boolean) {
        let release!: () => void;
        patchGate = { fail, gate: new Promise<void>((r) => (release = r)) };
        return () => release();
      },
      /** Holds every list read from now on. The returned function lets them through. */
      holdLists() {
        let release!: () => void;
        listGate = new Promise<void>((r) => (release = r));
        return () => {
          listGate = null;
          release();
        };
      },
    };
  }
  const titlesIn = (stage: string) =>
    within(column(stage))
      .queryAllByRole('button', { name: /^Role / })
      .map((b) => b.textContent?.match(/Role \d+/)?.[0]);

  it('puts a card moved with the stage menu at the top of a column that holds a newer card, where the server lists it', async () => {
    const server = sortingServer([
      ['1', 'applied', '2026-11-01T10:00:00Z'],
      ['2', 'interview', '2026-11-10T10:00:00Z'],
    ]);
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 2');
    const release = server.holdPatch(false);
    await user.selectOptions(within(column('Applied')).getByLabelText('Stage of Role 1'), 'interview');
    // At once, before the server answers.
    await waitFor(() => expect(titlesIn('Interview')).toEqual(['Role 1', 'Role 2']));
    expect(within(column('Interview')).getByLabelText('Stage of Role 1')).toHaveFocus();
    release();
    await screen.findByText('Moved to Interview.');
    await waitFor(() => expect(within(column('Applied')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });
    expect(titlesIn('Interview')).toEqual(['Role 1', 'Role 2']);
  });

  it.each([
    { when: 'soon after the move', later: 0, scrolls: true },
    { when: 'more than 2 s after the move', later: 2500, scrolls: false },
  ])('scrolls the card that keeps the focus into view when a read of the list moves it within its column $when: $scrolls', async ({ later, scrolls }) => {
    const server = sortingServer([
      ['1', 'applied', '2026-11-01T10:00:00Z'],
      ['2', 'interview', '2026-11-10T10:00:00Z'],
    ]);
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    const user = userEvent.setup();
    const { queryClient } = renderApp('/board');
    await screen.findByText('Role 2');
    const menu = () => within(column('Interview')).getByLabelText('Stage of Role 1');
    await user.selectOptions(within(column('Applied')).getByLabelText('Stage of Role 1'), 'interview');
    await screen.findByText('Moved to Interview.');
    await waitFor(() => expect(within(column('Applied')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });
    expect(titlesIn('Interview')).toEqual(['Role 1', 'Role 2']);
    expect(menu()).toHaveFocus();
    scrolled.mockClear();

    // Role 2 changes elsewhere, and the next read of the list puts it above Role 1.
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + later);
    server.touch('2');
    await act(() => queryClient.invalidateQueries());
    await waitFor(() => expect(titlesIn('Interview')).toEqual(['Role 2', 'Role 1']));
    expect(menu()).toHaveFocus();
    const card = menu().closest('[draggable]');
    if (scrolls) await waitFor(() => expect(scrolled.mock.contexts).toContain(card));
    else {
      await act(() => new Promise((r) => setTimeout(r, 50)));
      expect(scrolled).not.toHaveBeenCalled();
    }
  });

  it('puts the card back at its earlier place in its column when a keyboard move fails', async () => {
    const server = sortingServer([
      ['1', 'applied', '2026-11-01T10:00:00Z'],
      ['2', 'applied', '2026-11-02T10:00:00Z'],
      ['3', 'applied', '2026-11-03T10:00:00Z'],
    ]);
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    expect(titlesIn('Applied')).toEqual(['Role 3', 'Role 2', 'Role 1']);
    const card = (stage: string) => within(column(stage)).getByRole('button', { name: /Role 1/ });
    card('Applied').focus();
    const failMove = server.holdPatch(true);
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(card('Interview')).toHaveFocus());
    // The read of the list after the failure waits, so the board shows the rollback alone.
    const releaseLists = server.holdLists();
    failMove();
    expect(await screen.findByText(/Disk full/)).toBeInTheDocument();
    await waitFor(() => expect(card('Applied')).toHaveFocus());
    expect(titlesIn('Applied')).toEqual(['Role 3', 'Role 2', 'Role 1']);
    releaseLists();
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(titlesIn('Applied')).toEqual(['Role 3', 'Role 2', 'Role 1']);
    expect(card('Applied')).toHaveFocus();
  });

  it('keeps the card in the column of a later move that is stored when an earlier move fails after it', async () => {
    const server = sortingServer([
      ['1', 'applied', '2026-11-01T10:00:00Z'],
      ['2', 'applied', '2026-11-02T10:00:00Z'],
    ]);
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    const card = (stage: string) => within(column(stage)).getByRole('button', { name: /Role 1/ });
    card('Applied').focus();
    // The first move waits and then fails. The second goes through and settles first.
    const failFirst = server.holdPatch(true);
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(card('Interview')).toHaveFocus());
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(card('Offer')).toHaveFocus());
    await screen.findByText('Moved to Offer.');
    await waitFor(() => expect(within(column('Interview')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });
    // The read of the list after the failure waits, as a slow read does.
    const releaseLists = server.holdLists();
    failFirst();
    expect(await screen.findByText(/Disk full/)).toBeInTheDocument();
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(within(column('Applied')).queryByText('Role 1')).not.toBeInTheDocument();
    expect(card('Offer')).toHaveFocus();
    releaseLists();
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(within(column('Applied')).queryByText('Role 1')).not.toBeInTheDocument();
    expect(card('Offer')).toHaveFocus();
  });

  it('puts a card whose move failed back before the card that followed it, also after another card moved', async () => {
    const server = sortingServer([
      ['0', 'interview', '2026-10-01T10:00:00Z'],
      ['1', 'applied', '2026-11-01T10:00:00Z'],
      ['2', 'applied', '2026-11-02T10:00:00Z'],
      ['3', 'applied', '2026-11-03T10:00:00Z'],
    ]);
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 0');
    expect(titlesIn('Applied')).toEqual(['Role 3', 'Role 2', 'Role 1']);
    const failMove = server.holdPatch(true);
    await user.selectOptions(within(column('Applied')).getByLabelText('Stage of Role 2'), 'interview');
    await waitFor(() => expect(titlesIn('Interview')).toEqual(['Role 2', 'Role 0']));
    // Role 0, which came after Role 2 in the list, moves meanwhile and goes to the front of the list.
    await user.selectOptions(within(column('Interview')).getByLabelText('Stage of Role 0'), 'offer');
    await screen.findByText('Moved to Offer.');
    const releaseLists = server.holdLists();
    failMove();
    expect(await screen.findByText(/Disk full/)).toBeInTheDocument();
    await waitFor(() => expect(titlesIn('Interview')).toEqual([]));
    expect(titlesIn('Applied')).toEqual(['Role 3', 'Role 2', 'Role 1']);
    releaseLists();
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(titlesIn('Applied')).toEqual(['Role 3', 'Role 2', 'Role 1']);
  });

  it('keeps the card where a later move put it when an earlier move fails while the later one is on its way', async () => {
    const server = gatedServer();
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    const card = (stage: string) => within(column(stage)).getByRole('button', { name: /Role 1/ });
    card('Applied').focus();
    const failFirst = server.hold('1', true);
    const landSecond = server.hold('1', false);
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(card('Interview')).toHaveFocus());
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(card('Offer')).toHaveFocus());
    await waitFor(() => expect(within(column('Applied')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });

    failFirst();
    expect(await screen.findByText(/Disk full/)).toBeInTheDocument();
    await act(() => new Promise((r) => setTimeout(r, 50)));
    // The card stays where the second move put it, and does not go back to Applied for a moment.
    expect(within(column('Applied')).queryByRole('button', { name: /Role 1/ })).not.toBeInTheDocument();
    expect(card('Offer')).toHaveFocus();
    landSecond();
    await screen.findByText('Moved to Offer.');
    await waitFor(() => expect(server.stored['1']).toBe('offer'));
    await waitFor(() => expect(within(column('Interview')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });
    expect(card('Offer')).toHaveFocus();
  });

  it('leaves the focus on the title when the user clicks it after a move with the stage menu', async () => {
    stageServer();
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    await user.selectOptions(within(column('Applied')).getByLabelText('Stage of Role 1'), 'offer');
    const menu = within(column('Offer')).getByLabelText('Stage of Role 1');
    await waitFor(() => expect(menu).toHaveFocus());
    await waitFor(() => expect(within(column('Applied')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });

    // The click opens the application, and the board renders again. The focus stays on the title.
    const title = within(column('Offer')).getByRole('button', { name: /Role 1/ });
    await user.click(title);
    await screen.findByRole('complementary', { name: 'Application details' });
    fireEvent.dragOver(column('Interview'), { dataTransfer: { dropEffect: 'move' } });
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(title).toHaveFocus();
  });

  it('leaves the focus on the stage menu when the user moves to it with Tab after a keyboard move', async () => {
    stageServer();
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    within(column('Applied'))
      .getByRole('button', { name: /Role 1/ })
      .focus();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(within(column('Interview')).getByRole('button', { name: /Role 1/ })).toHaveFocus());
    await waitFor(() => expect(within(column('Applied')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });

    await user.tab();
    const menu = within(column('Interview')).getByLabelText('Stage of Role 1');
    expect(menu).toHaveFocus();
    // The board renders again, here from a drag over a column. The focus stays on the menu.
    fireEvent.dragOver(column('Offer'), { dataTransfer: { dropEffect: 'move' } });
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(menu).toHaveFocus();
  });

  it('leaves the focus behind on a drop, also when the card moved by keyboard or by its stage menu before', async () => {
    stageServer();
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    const card = (stage: string) => within(column(stage)).getByRole('button', { name: /Role 1/ });
    const menu = (stage: string) => within(column(stage)).getByLabelText('Stage of Role 1');
    const fadedOut = (stage: string) => waitFor(() => expect(within(column(stage)).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });
    const data = { getData: () => '1', setData: () => {}, dropEffect: 'move', effectAllowed: 'move' };

    // A keyboard move: the focus follows the card.
    card('Applied').focus();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(card('Interview')).toHaveFocus());
    await fadedOut('Applied');

    // A drop while the card's own button has the focus. The card moves, and the focus stays with the copy that fades out.
    fireEvent.drop(column('Offer'), { dataTransfer: data });
    await screen.findByText('Moved to Offer.');
    await fadedOut('Interview');
    expect(card('Offer')).not.toHaveFocus();
    expect(menu('Offer')).not.toHaveFocus();

    // A move with the stage menu: the focus follows to the menu.
    await user.selectOptions(menu('Offer'), 'rejected');
    await waitFor(() => expect(menu('Rejected')).toHaveFocus());
    await fadedOut('Offer');

    // A drop while the menu has the focus. The same holds.
    fireEvent.drop(column('Withdrawn'), { dataTransfer: data });
    await screen.findByText('Moved to Withdrawn.');
    await fadedOut('Rejected');
    expect(card('Withdrawn')).not.toHaveFocus();
    expect(menu('Withdrawn')).not.toHaveFocus();
  });

  it('moves the application back with the undo, and the stage history holds both changes', async () => {
    const { patches } = stageServer();
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    await user.selectOptions(screen.getByLabelText('Stage of Role 1'), 'offer');
    await waitFor(() => expect(within(column('Offer')).getByText('Role 1')).toBeInTheDocument());
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(within(column('Applied')).getByText('Role 1')).toBeInTheDocument());
    // The card leaves its old column after its fade.
    await waitFor(() => expect(within(column('Offer')).queryByText('Role 1')).not.toBeInTheDocument(), { timeout: 3000 });
    // The undo is a move like any other: the same request with the earlier stage.
    expect(patches()).toEqual([{ stage: 'offer' }, { stage: 'applied' }]);
    // The toast closes with the undo. Its fade is 160ms, longer than the card's, so it may still be leaving here.
    await waitFor(() => expect(screen.queryByText('Moved to Offer.')).not.toBeInTheDocument());

    await user.click(within(column('Applied')).getByRole('button', { name: /Role 1/ }));
    const panel = await screen.findByRole('complementary', { name: 'Application details' });
    const history = within(panel).getByRole('heading', { name: 'Stage history' }).parentElement!;
    // The history may first show its cached rows from before the undo, so wait for the refetch.
    await waitFor(
      () =>
        expect(
          within(history)
            .getAllByRole('listitem')
            .map((li) => li.querySelector('span:last-child')?.textContent),
        ).toEqual(['Created in Applied', 'Applied to Offer', 'Offer to Applied']),
      { timeout: 3000 },
    );
  });

  it('reports a failed undo and leaves the card in its new column', async () => {
    const { patches } = stageServer(true);
    const user = userEvent.setup();
    renderApp('/board');
    await screen.findByText('Role 1');
    await user.selectOptions(screen.getByLabelText('Stage of Role 1'), 'offer');
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    const error = await screen.findByRole('alert');
    expect(error).toHaveTextContent('Undo failed.');
    expect(error).toHaveTextContent('Disk full.');
    expect(patches()).toEqual([{ stage: 'offer' }, { stage: 'applied' }]);
    expect(within(column('Offer')).getByText('Role 1')).toBeInTheDocument();
  });

  it('names the page Board in its heading and in the document title', async () => {
    mockApi({ ...base, 'GET /api/applications': () => [app('1', 'applied')] });
    renderApp('/board');
    expect(await screen.findByRole('heading', { level: 1, name: 'Board' })).toBeInTheDocument();
    expect(document.title).toBe('Board · sieve');
  });

  it('hides the drag hint on a touch screen and gives the board controls 44px', async () => {
    mockApi({ ...base, 'GET /api/applications': () => [app('1', 'applied')], 'GET /api/applications/1/events': () => [] });
    renderApp('/board?app=1');
    await screen.findByText('Role 1', { selector: 'span' });
    expect(screen.getByText(/^Drag a card to another column/)).toHaveClass('touch:hidden');
    // The stage menu is 28px with a mouse. Its own height must not take away the 44px and 16px text of a touch screen.
    const menu = screen.getByLabelText('Stage of Role 1');
    expect(menu).toHaveClass('h-7', 'text-xs', 'touch:h-11', 'touch:text-base', 'pl-2', 'pr-6');
    expect(menu).not.toHaveClass('pr-7');
    // A column keeps room for "Withdrawn" in its stage menu, more with the 16px text of a touch screen, and the board scrolls sideways.
    expect(column('Applied').parentElement).toHaveClass(
      'md:grid-cols-[repeat(5,minmax(8.5rem,1fr))]',
      'md:touch:grid-cols-[repeat(5,minmax(9.5rem,1fr))]',
      'md:overflow-x-auto',
    );
    expect(within(column('Applied')).getByRole('button', { name: /Role 1/ })).toHaveClass('touch:min-h-11');
    const panel = await screen.findByRole('complementary', { name: 'Application details' });
    const close = within(panel).getByRole('button', { name: /Close/ });
    expect(close).toHaveClass('touch:h-11');
    expect(close.parentElement).toHaveClass('touch:h-12');
    expect(within(panel).getByRole('link', { name: /Open posting/ })).toHaveClass('touch:min-h-11');
    // Padding on the inline link gave 40px. The invisible area reaches 16px above and below the 12px text.
    expect(within(panel).getByRole('link', { name: 'Show in job list' })).toHaveClass('relative', 'touch:after:absolute', 'touch:after:-inset-y-4');
    expect(within(panel).getByLabelText('Notes')).toHaveClass('touch:text-base');
    expect(within(panel).getByLabelText('Interview date and time')).toHaveClass('touch:h-11', 'touch:text-base');
  });
});
