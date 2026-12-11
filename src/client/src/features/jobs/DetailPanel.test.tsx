import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MatchDetail, PostingDetail } from '../../../../shared/api';
import { STATUS, makeItem, mockApi, renderApp } from '../../test-utils';
import { resetToastsForTests } from '../../lib/toast';
import { mockMedia } from '../../test/media';
import { mockHomeScreenApp } from '../../test/homeScreen';

function match(extra: Partial<MatchDetail> = {}): MatchDetail {
  return {
    state: 'scored',
    totalScore: 82,
    stale: false,
    excludedReason: null,
    failReason: null,
    skillsScore: 90,
    experienceScore: 80,
    preferenceScore: 70,
    locationScore: 60,
    matchedSkills: ['React', 'TypeScript'],
    missingSkills: ['Go'],
    assessment: 'You fit the stack.',
    softViolations: [],
    provider: 'local',
    model: 'm',
    ...extra,
  };
}

function detailFor(id: string, m: MatchDetail, extra: Partial<PostingDetail> = {}): PostingDetail {
  const item = makeItem(id, 82);
  return {
    ...item,
    description: 'Build things.',
    facts: null,
    sourceLinks: [{ id, source: 'jobindex', url: item.url, primary: true }],
    application: null,
    coverLetter: null,
    matchAnalysis: null,
    match: m,
    ...extra,
  };
}

function open(m: MatchDetail, extra: Partial<PostingDetail> = {}) {
  const item = makeItem('7', 82);
  const detail: PostingDetail = {
    ...item,
    description: 'Build things.',
    facts: {
      requiredSkills: ['React'],
      optionalSkills: [],
      seniority: 'senior',
      workArrangement: 'remote',
      location: { city: 'Copenhagen', country: 'Denmark' },
      requiredLanguages: [],
      salary: null,
      summary: 'A frontend role.',
    },
    sourceLinks: [{ id: '7', source: 'jobindex', url: item.url, primary: true }],
    application: null,
    coverLetter: null,
    matchAnalysis: null,
    match: m,
    ...extra,
  };
  mockApi({
    'GET /api/auth/me': () => ({ authRequired: false, authenticated: true }),
    'GET /api/status': () => STATUS,
    'GET /api/sources': () => [],
    'GET /api/postings': () => ({ items: [item], total: 1, nextOffset: null }),
    'GET /api/postings/7': () => detail,
    'PATCH /api/postings/7': () => ({ previous: [] }),
  });
  renderApp('/jobs?id=7');
}

/** The mosaic tile whose heading has this name. */
async function tile(name: string | RegExp): Promise<HTMLElement> {
  return (await screen.findByRole('heading', { name, level: 3 })).closest('section') as HTMLElement;
}

describe('detail mosaic', () => {
  beforeEach(() => resetToastsForTests());
  afterEach(() => {
    vi.unstubAllGlobals();
    resetToastsForTests();
  });

  it('puts the facts and the description before the cover letter and the analysis on a mosaic narrower than 768px', async () => {
    open(match());
    const facts = await tile('Facts');
    const description = await tile(/^Description/);
    const letter = await tile('Cover letter');
    const analysis = await tile('Expanded analysis');
    const sources = await tile(/^Sources/);
    // CSS order moves the letter, the analysis and the sources after the rest below the 3xl container width (48rem).
    for (const t of [letter, analysis, sources]) expect(t).toHaveClass('@max-3xl:order-1');
    for (const t of [facts, description]) expect(t.className).not.toMatch(/order-/);
    // The document order stays, so the tab order on wide screens does not change.
    expect(letter.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Below 768px the facts follow the assessment, so the assessment has no down notch to the letter.
    const assessment = await tile('Assessment');
    expect(assessment).toHaveClass('@3xl:notch-right');
    expect(assessment.className).not.toMatch(/notch-down/);
  });

  it('takes each tile that CSS order moves from before the description to after it out of scroll anchoring, so the description opens below its heading', async () => {
    // jsdom has no layout. e2e/scenario-description.mjs checks the heading's place in Chrome.
    open(match());
    const description = await tile(/^Description/);
    await tile('Cover letter');
    const tiles = [...description.parentElement!.querySelectorAll(':scope > section')];
    const moved = tiles.filter((t) => t.classList.contains('@max-3xl:order-1') && description.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_PRECEDING);
    expect(moved.map((t) => t.querySelector('h3')?.textContent)).toEqual(['Cover letter', 'Expanded analysis']);
    // The browser anchors on the first visible element in page order. A moved tile under the description would stay still
    // while the description grows, and the view would jump to the end of the text.
    for (const t of moved) expect(t).toHaveClass('@max-3xl:[overflow-anchor:none]');
    // The other tiles keep anchoring, so a tile that grows above what the user reads does not push it away.
    for (const t of tiles.filter((t) => !moved.includes(t))) expect(t.className).not.toMatch(/overflow-anchor/);
  });

  it('gives the tag buttons of the facts a 44px size on a touch screen', async () => {
    // Real size, not an invisible hit area: the tags stand 6px apart, so wider hit areas would overlap.
    open(match(), { tags: ['TypeScript', 'Go'] });
    const tag = await screen.findByRole('button', { name: 'Filter by tag Go' });
    expect(tag).toHaveClass('touch:min-h-11', 'touch:min-w-11', 'touch:px-3');
  });

  it('shrinks an empty "Missing skills" tile to one line', async () => {
    open(match({ missingSkills: [] }));
    const missing = await tile('Missing skills: none');
    expect(missing).toHaveTextContent(/^Missing skills: none$/);
    expect(within(missing).queryByRole('list')).not.toBeInTheDocument();
    expect(missing).toHaveClass('col-span-6', 'py-3');
    // It sits below "Matched skills" and above the assessment, so it carries the notch.
    expect(missing).toHaveClass('notch-down');
    const matched = await tile('Matched skills (2)');
    expect(matched).toHaveClass('col-span-6');
    expect(matched.className).not.toMatch(/notch/);
  });

  it('keeps the two skill tiles side by side when skills are missing', async () => {
    open(match());
    const missing = await tile('Missing skills (1)');
    expect(within(missing).getByRole('list', { name: 'Missing skills' })).toHaveTextContent('Go');
    expect(missing).toHaveClass('@md:col-span-3');
    expect(await tile('Matched skills (2)')).toHaveClass('@md:col-span-3', '@md:notch-down');
  });
});

describe('description', () => {
  beforeEach(() => resetToastsForTests());
  afterEach(() => {
    vi.unstubAllGlobals();
    resetToastsForTests();
  });

  const TEXT = 'Build things with TypeScript and React.';
  const disclosure = () => screen.findByRole('button', { name: /^Description/ });

  /** Opens posting 7 of two postings, whose descriptions are "First text." and "Second text.". */
  function openFirstOfTwo() {
    const items = [makeItem('7', 82), makeItem('8', 70)];
    const details: Record<string, PostingDetail> = {
      '7': detailFor('7', match(), { description: 'First text.' }),
      '8': detailFor('8', match(), { description: 'Second text.' }),
    };
    mockApi({
      'GET /api/auth/me': () => ({ authRequired: false, authenticated: true }),
      'GET /api/status': () => STATUS,
      'GET /api/sources': () => [],
      'GET /api/postings': () => ({ items, total: 2, nextOffset: null }),
      'GET /api/postings/7': () => details['7'],
      'GET /api/postings/8': () => details['8'],
      'PATCH /api/postings/7': () => ({ previous: [] }),
      'PATCH /api/postings/8': () => ({ previous: [] }),
    });
    return renderApp('/jobs?id=7');
  }

  it('starts collapsed below 640px: the heading is a button that says it shows the text, and the text is not there', async () => {
    mockMedia({ width: 639 });
    open(match(), { description: TEXT });
    const button = await disclosure();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    // Collapsed, the body is not rendered, so the button points at nothing.
    expect(button).not.toHaveAttribute('aria-controls');
    expect(button).toHaveTextContent(/^DescriptionShow$/);
    expect(button.closest('h3')).not.toBeNull();
    expect(screen.queryByText(TEXT)).not.toBeInTheDocument();
    // The whole heading row takes the tap, at least 44px high on a touch screen.
    expect(button).toHaveClass('w-full', 'touch:min-h-11');
  });

  it('starts expanded from 640px: the text shows, and the heading says it hides the text', async () => {
    mockMedia({ width: 640 });
    open(match(), { description: TEXT });
    const button = await disclosure();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveTextContent(/^DescriptionHide$/);
    const text = screen.getByText(TEXT);
    expect(text.closest(`#${CSS.escape(button.getAttribute('aria-controls')!)}`)).not.toBeNull();
  });

  it('shows the full description when the user activates the heading, and hides it on the next activation', async () => {
    mockMedia({ width: 390 });
    open(match(), { description: TEXT });
    const user = userEvent.setup();
    const button = await disclosure();
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveTextContent(/Hide$/);
    const text = screen.getByText(TEXT);
    expect(text.closest(`#${CSS.escape(button.getAttribute('aria-controls')!)}`)).not.toBeNull();
    // The keyboard works too.
    button.focus();
    await user.keyboard('{Enter}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).not.toHaveAttribute('aria-controls');
    expect(screen.queryByText(TEXT)).not.toBeInTheDocument();
  });

  it('opens the next posting with its description collapsed below 640px after the user expanded the one before', async () => {
    mockMedia({ width: 390 });
    const { history } = openFirstOfTwo();
    const user = userEvent.setup();
    await user.click(await disclosure());
    expect(await screen.findByText('First text.')).toBeInTheDocument();

    history.push('/jobs?id=8');
    await screen.findByRole('heading', { name: 'Job 8', level: 2 });
    await waitFor(() => expect(screen.queryByText('First text.')).not.toBeInTheDocument());
    expect(await disclosure()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Second text.')).not.toBeInTheDocument();
  });

  it('opens the next posting with its description expanded from 640px after the user collapsed the one before', async () => {
    mockMedia({ width: 1440 });
    const { history } = openFirstOfTwo();
    const user = userEvent.setup();
    expect(await screen.findByText('First text.')).toBeInTheDocument();
    await user.click(await disclosure());
    expect(screen.queryByText('First text.')).not.toBeInTheDocument();

    history.push('/jobs?id=8');
    await screen.findByRole('heading', { name: 'Job 8', level: 2 });
    expect(await screen.findByText('Second text.')).toBeInTheDocument();
    expect(await disclosure()).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps the description as it was when the window crosses 640px while a posting is open', async () => {
    const media = mockMedia({ width: 1440 });
    const { history } = openFirstOfTwo();
    expect(await screen.findByText('First text.')).toBeInTheDocument();
    act(() => media.set({ width: 390 }));
    expect(await disclosure()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('First text.')).toBeInTheDocument();

    // A posting opened on the narrow window starts collapsed, and stays so when the window widens.
    history.push('/jobs?id=8');
    await screen.findByRole('heading', { name: 'Job 8', level: 2 });
    await waitFor(() => expect(screen.queryByText('First text.')).not.toBeInTheDocument());
    expect(await disclosure()).toHaveAttribute('aria-expanded', 'false');
    act(() => media.set({ width: 1440 }));
    expect(await disclosure()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Second text.')).not.toBeInTheDocument();
  });

  it('states that the source gave no description and offers nothing to expand', async () => {
    open(match(), { description: null });
    const heading = await screen.findByRole('heading', { name: 'Description', level: 3 });
    expect(within(heading.closest('section')!).getByText('The source gave no description for this posting.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Description/ })).not.toBeInTheDocument();
    expect(within(heading).queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('posting links', () => {
  const LINKEDIN = 'https://dk.linkedin.com/jobs/view/software-engineer-at-nordea-4488881572';

  /** Opens posting 7 with one source at this URL. */
  function openFrom(source: string, url: string) {
    open(match(), { source, sources: [source], url, sourceLinks: [{ id: '7', source, url, primary: true }] });
  }

  async function openPostingLink(): Promise<HTMLElement> {
    return screen.findByRole('link', { name: /^Open posting/ });
  }

  async function sourceLink(name: string): Promise<HTMLElement> {
    return within(await tile(/^Sources/)).getByRole('link', { name: new RegExp(`^${name}`) });
  }

  it('opens a LinkedIn posting in the LinkedIn app from Open posting in the home-screen web app', async () => {
    mockHomeScreenApp();
    openFrom('linkedin', LINKEDIN);
    const link = await openPostingLink();
    expect(link).toHaveAttribute('href', 'linkedin://job/4488881572');
    expect(link).not.toHaveAttribute('target');
    expect(link).toHaveAccessibleName('Open posting (opens in the LinkedIn app)');
    // iOS hands the link to the app and loads nothing, so sieve keeps the detail view of the posting.
    // jsdom cannot follow the link, so the default action stops at the document. Sieve's own handlers still run.
    document.addEventListener('click', (e) => e.preventDefault(), { once: true });
    await userEvent.setup().click(link);
    expect(screen.getByRole('heading', { name: 'Job 7', level: 2 })).toBeInTheDocument();
  });

  it('opens a LinkedIn posting in the LinkedIn app from the LinkedIn link of the Sources tile in the home-screen web app', async () => {
    mockHomeScreenApp();
    openFrom('linkedin', LINKEDIN);
    const link = await sourceLink('LinkedIn');
    expect(link).toHaveAttribute('href', 'linkedin://job/4488881572');
    expect(link).not.toHaveAttribute('target');
    expect(link).toHaveAccessibleName('LinkedIn (opens in the LinkedIn app)');
  });

  it('opens the web page of a LinkedIn posting in a new tab in a browser tab', async () => {
    openFrom('linkedin', LINKEDIN);
    const link = await openPostingLink();
    expect(link).toHaveAttribute('href', LINKEDIN);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAccessibleName('Open posting (opens in a new tab)');
    const source = await sourceLink('LinkedIn');
    expect(source).toHaveAttribute('href', LINKEDIN);
    expect(source).toHaveAttribute('target', '_blank');
  });

  it('opens the web page of a posting of another source in a new tab in the home-screen web app', async () => {
    mockHomeScreenApp();
    const JOBINDEX = 'https://www.jobindex.dk/jobannonce/h1234567/frontend-developer';
    openFrom('jobindex', JOBINDEX);
    const link = await openPostingLink();
    expect(link).toHaveAttribute('href', JOBINDEX);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAccessibleName('Open posting (opens in a new tab)');
    const source = await sourceLink('Jobindex');
    expect(source).toHaveAttribute('href', JOBINDEX);
    expect(source).toHaveAttribute('target', '_blank');
  });
});
