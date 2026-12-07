import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PostingListItem } from '../../../../shared/api';
import { STATUS, makeItem, mockApi, renderApp } from '../../test-utils';
import { resetToastsForTests } from '../../lib/toast';
import { mockMedia } from '../../test/media';

/** Three postings: two remote, one on site. The list answers the work arrangement filter. */
function setup() {
  const items: PostingListItem[] = [makeItem('1', 90), makeItem('2', 70), makeItem('3', 60, { workArrangement: 'onsite' })];
  return mockApi({
    'GET /api/auth/me': () => ({ authRequired: false, authenticated: true }),
    'GET /api/status': () => STATUS,
    'GET /api/sources': () => [],
    'GET /api/postings': (_c, url) => {
      const work = url.searchParams.get('work');
      const shown = work ? items.filter((i) => i.workArrangement === work) : items;
      return { items: shown, total: shown.length, nextOffset: null };
    },
  });
}

const filtersButton = () => screen.getByRole('button', { name: /^Filters/ });

describe('filter sheet below 640px', () => {
  beforeEach(() => resetToastsForTests());
  afterEach(() => {
    vi.unstubAllGlobals();
    resetToastsForTests();
  });

  it('starts closed on a phone, also with filters in the address, and the button counts them', async () => {
    mockMedia({ coarse: true, width: 430 });
    setup();
    renderApp('/jobs?work=remote&minScore=70');
    await screen.findByText('Job 1');
    expect(filtersButton()).toHaveTextContent('Filters (2)');
    expect(filtersButton()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog', { name: 'Filters' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Work arrangement')).not.toBeInTheDocument();
  });

  it('opens the filters as a full-screen sheet whose button shows the live count and closes it', async () => {
    mockMedia({ coarse: true, width: 430 });
    setup();
    const user = userEvent.setup();
    const { history } = renderApp('/jobs');
    await screen.findByText('Job 1');

    await user.click(filtersButton());
    const sheet = within(await screen.findByRole('dialog', { name: 'Filters' }));
    expect(filtersButton()).toHaveAttribute('aria-expanded', 'true');
    expect(sheet.getByRole('heading', { name: 'Filters' })).toBeInTheDocument();
    expect(sheet.getByRole('button', { name: 'Show 3 postings' })).toHaveClass('h-11', 'w-full');
    // The status filters are chips of the shared control.
    expect(sheet.getByRole('checkbox', { name: 'Dismissed' }).closest('label')).toHaveClass('touch:h-11');
    // The plain checkboxes below the fields are 44px rows on a touch screen too.
    for (const name of ['Unread only', 'Show excluded', 'Show duplicates'])
      expect(sheet.getByRole('checkbox', { name }).closest('label')).toHaveClass('touch:min-h-11');

    // A filter writes to the address at once, and the count follows.
    await user.selectOptions(sheet.getByLabelText('Work arrangement'), 'onsite');
    await waitFor(() => expect(history.location.search).toBe('?work=onsite'));
    const show = await sheet.findByRole('button', { name: 'Show 1 posting' });

    await user.click(show);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Filters' })).not.toBeInTheDocument());
    expect(filtersButton()).toHaveAttribute('aria-expanded', 'false');
    expect(filtersButton()).toHaveTextContent('Filters (1)');
    expect(screen.getByText('Job 3')).toBeInTheDocument();
    expect(screen.queryByText('Job 1')).not.toBeInTheDocument();
  });

  it('closes the sheet with its Close button and keeps the filters', async () => {
    mockMedia({ coarse: true, width: 430 });
    setup();
    const user = userEvent.setup();
    const { history } = renderApp('/jobs?work=remote');
    await screen.findByText('Job 1');
    await user.click(filtersButton());
    const sheet = within(await screen.findByRole('dialog', { name: 'Filters' }));
    expect(sheet.getByLabelText('Work arrangement')).toHaveValue('remote');
    await user.click(sheet.getByRole('button', { name: 'Close filters' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Filters' })).not.toBeInTheDocument());
    expect(history.location.search).toBe('?work=remote');
  });

  it('keeps the filter panel in the page and opens it on load with filters in the address from 640px', async () => {
    mockMedia({ width: 1440 });
    setup();
    renderApp('/jobs?work=remote&minScore=70');
    await screen.findByText('Job 1');
    expect(filtersButton()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Work arrangement')).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Show \d+ posting/ })).not.toBeInTheDocument();
  });

  it('opens and closes the panel in the page at 640px', async () => {
    mockMedia({ width: 640 });
    setup();
    const user = userEvent.setup();
    renderApp('/jobs');
    await screen.findByText('Job 1');
    expect(screen.getByLabelText('Work arrangement')).not.toBeVisible();
    await user.click(filtersButton());
    expect(screen.getByLabelText('Work arrangement')).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(filtersButton());
    expect(screen.getByLabelText('Work arrangement')).not.toBeVisible();
  });

  it('closes the open panel instead of opening the sheet when the window gets narrower than 640px', async () => {
    const media = mockMedia({ width: 1440 });
    setup();
    renderApp('/jobs?work=remote');
    await screen.findByText('Job 1');
    expect(filtersButton()).toHaveAttribute('aria-expanded', 'true');

    act(() => media.set({ width: 500 }));
    expect(screen.queryByRole('dialog', { name: 'Filters' })).not.toBeInTheDocument();
    expect(filtersButton()).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('verdict filter', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Four postings: one for each verdict and one without an analysis. The list answers the verdict filter as the server does. */
  function setupVerdicts() {
    const items: PostingListItem[] = [
      makeItem('1', 90, { title: 'Apply job', analysis: { state: 'ready', verdict: 'apply' } }),
      makeItem('2', 80, { title: 'Consider job', analysis: { state: 'ready', verdict: 'consider' } }),
      makeItem('3', 70, { title: 'Skip job', analysis: { state: 'ready', verdict: 'skip' } }),
      makeItem('4', 60, { title: 'Plain job', analysis: null }),
    ];
    return mockApi({
      'GET /api/auth/me': () => ({ authRequired: false, authenticated: true }),
      'GET /api/status': () => STATUS,
      'GET /api/sources': () => [],
      'GET /api/postings': (_c, url) => {
        const verdict = url.searchParams.get('verdict');
        const wanted = verdict?.split(',') ?? [];
        const shown = verdict ? items.filter((i) => wanted.includes(i.analysis?.verdict ?? 'none')) : items;
        return { items: shown, total: shown.length, nextOffset: null };
      },
    });
  }

  it('limits the list to the chosen verdicts, writes them to the address, and counts the filter', async () => {
    mockMedia({ width: 1440 });
    setupVerdicts();
    const user = userEvent.setup();
    const { history } = renderApp('/jobs');
    await screen.findByText('Apply job');
    await user.click(filtersButton());
    const group = within(screen.getByRole('group', { name: 'Analysis' }));
    expect(group.getAllByRole('checkbox').map((c) => c.closest('label')!.textContent)).toEqual(['Apply', 'Consider', 'Skip', 'No analysis']);

    await user.click(group.getByRole('checkbox', { name: 'Apply' }));
    await waitFor(() => expect(history.location.search).toBe('?verdict=apply'));
    await waitFor(() => expect(screen.queryByText('Consider job')).not.toBeInTheDocument());
    expect(screen.getByText('Apply job')).toBeInTheDocument();
    expect(screen.getByText('1 posting')).toBeInTheDocument();
    expect(filtersButton()).toHaveTextContent('Filters (1)');

    // A second chip adds its verdict to the filter.
    await user.click(group.getByRole('checkbox', { name: 'Consider' }));
    await waitFor(() => expect(history.location.search).toBe('?verdict=apply%2Cconsider'));
    expect(await screen.findByText('Consider job')).toBeInTheDocument();
    expect(screen.queryByText('Plain job')).not.toBeInTheDocument();
    expect(filtersButton()).toHaveTextContent('Filters (1)');

    // The fourth chip keeps all four on, as the status chips do.
    await user.click(group.getByRole('checkbox', { name: 'Skip' }));
    await user.click(group.getByRole('checkbox', { name: 'No analysis' }));
    await waitFor(() => expect(history.location.search).toBe('?verdict=apply%2Cconsider%2Cskip%2Cnone'));
    for (const c of group.getAllByRole('checkbox')) expect(c).toBeChecked();
    expect(await screen.findByText('Plain job')).toBeInTheDocument();
    await user.click(group.getByRole('checkbox', { name: 'Skip' }));
    await user.click(group.getByRole('checkbox', { name: 'No analysis' }));

    // With the last chip off, the filter is off.
    await user.click(group.getByRole('checkbox', { name: 'Apply' }));
    await user.click(group.getByRole('checkbox', { name: 'Consider' }));
    await waitFor(() => expect(history.location.search).toBe(''));
    expect(await screen.findByText('Plain job')).toBeInTheDocument();
  });

  it('shows the postings without a verdict with "No analysis", and keeps the filter on a reload', async () => {
    mockMedia({ width: 1440 });
    setupVerdicts();
    renderApp('/jobs?verdict=none');
    expect(await screen.findByText('Plain job')).toBeInTheDocument();
    expect(screen.queryByText('Apply job')).not.toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Analysis' })).getByRole('checkbox', { name: 'No analysis' })).toBeChecked();
  });
});
