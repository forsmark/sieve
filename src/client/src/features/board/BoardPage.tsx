import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { AnimatePresence, motion, useIsPresent } from 'framer-motion';
import type { ApplicationDto } from '../../../../shared/api';
import { APPLICATION_STAGES, type ApplicationStage } from '../../../../shared/schemas';
import { api } from '../../api/endpoints';
import { qk } from '../../api/keys';
import { Badge, EmptyState, ErrorState, LoadingState, Select, cx } from '../../components/ui';
import { dateOnly, dateTime } from '../../lib/format';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { ApplicationPanel } from './ApplicationPanel';
import { STAGE_LABEL, useMoveApplication } from './stages';

export function BoardPage() {
  const search = useSearch({ from: '/board' });
  const navigate = useNavigate({ from: '/board' });
  const apps = useQuery({ queryKey: qk.applications, queryFn: api.applications });
  const move = useMoveApplication();
  useDocumentTitle('Board');
  const [dragOver, setDragOver] = useState<ApplicationStage | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  // Each column renders its own cards, so a card that changes column mounts anew there, and the old one fades out with the focus.
  // The card last moved by keyboard or by its stage menu keeps the focus wherever it goes: its move, a rollback after a
  // failure, or a later move. A keyboard move focuses the card, a menu move the stage menu. A drop ends that, so a drop
  // leaves the focus where it is.
  const [followFocus, setFollowFocus] = useState<FollowFocus | null>(null);

  const open = (id: string | undefined) => void navigate({ search: id ? { app: id } : {} });
  const selected = search.app ? apps.data?.find((a) => a.postingId === search.app) : undefined;

  const onDrop = (e: DragEvent, stage: ApplicationStage) => {
    e.preventDefault();
    setDragOver(null);
    const id = e.dataTransfer.getData('text/plain') || dragging;
    setDragging(null);
    const app = apps.data?.find((a) => a.postingId === id);
    if (app && app.stage !== stage) moveWithoutFocus(app.postingId, stage);
  };

  /** A move by drag. It leaves the focus where it is. */
  const moveWithoutFocus = (id: string, stage: ApplicationStage) => {
    setFollowFocus(null);
    move.mutate({ id, stage });
  };

  /** A move with the stage menu. The menu of the card in its new column takes the focus. */
  const moveByMenu = (id: string, stage: ApplicationStage) => {
    setFollowFocus({ postingId: id, target: 'menu', at: Date.now() });
    move.mutate({ id, stage });
  };

  /** Scrolls the card that keeps the focus into view, while focus is on one of its controls in its current column. */
  const keepInView = (id: string) => {
    if (followFocus?.postingId !== id || !scrollsWithMove(followFocus.at)) return;
    const el = document.activeElement;
    if (!(el instanceof HTMLElement) || el.dataset.card !== id || el.closest('[data-leaving]')) return;
    el.closest('[draggable]')?.scrollIntoView({ block: 'nearest' });
  };

  const onCardKey = (e: KeyboardEvent, app: ApplicationDto) => {
    if (!e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    const i = APPLICATION_STAGES.indexOf(app.stage);
    const next = APPLICATION_STAGES[i + (e.key === 'ArrowRight' ? 1 : -1)];
    if (!next) return;
    setFollowFocus({ postingId: app.postingId, target: 'card', at: Date.now() });
    move.mutate({ id: app.postingId, stage: next });
  };

  return (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-3 sm:p-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <h1 className="text-4xl font-bold tracking-tight">Board</h1>
          {/* Drag and the arrow keys need a mouse and a keyboard. On a touch screen the stage menu of each card does the job. */}
          <p className="max-w-[60ch] text-xs text-muted touch:hidden">
            Drag a card to another column, use the stage menu on a card, or press Shift with the left or right arrow on a focused card.
          </p>
        </div>
        {apps.isPending && <LoadingState label="Loading applications" />}
        {apps.isError && <ErrorState error={apps.error} onRetry={() => void apps.refetch()} />}
        {apps.isSuccess && apps.data.length === 0 && (
          <EmptyState
            title="No applications yet."
            action={
              <Link to="/jobs" className="font-semibold underline decoration-accent decoration-2">
                Go to jobs
              </Link>
            }
          >
            Mark a posting as applied in the job list, and it appears here in the first column.
          </EmptyState>
        )}
        {apps.isSuccess && apps.data.length > 0 && (
          /*
            A column keeps room for its cards: the stage menu shows "Withdrawn" in full at 136px, and at 152px with the 16px text of a
            touch screen. Where five columns do not fit, as beside the application panel at 1024px, the board scrolls sideways.
          */
          <div className="mosaic grid-cols-1 md:min-h-0 md:flex-1 md:grid-cols-[repeat(5,minmax(8.5rem,1fr))] md:overflow-x-auto md:touch:grid-cols-[repeat(5,minmax(9.5rem,1fr))]">
            {APPLICATION_STAGES.map((stage) => {
              const cards = apps.data.filter((a) => a.stage === stage);
              return (
                <section
                  key={stage}
                  aria-label={`${STAGE_LABEL[stage]}, ${cards.length} applications`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOver !== stage) setDragOver(stage);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(null);
                  }}
                  onDrop={(e) => onDrop(e, stage)}
                  className={cx(
                    'tile tile-ground flex min-h-24 flex-col md:min-h-0',
                    // The notch shows the direction of the process, from one stage to the next.
                    (stage === 'applied' || stage === 'interview') && 'md:notch-right',
                    dragOver === stage && 'outline-2 -outline-offset-2 outline-accent',
                  )}
                >
                  <h2 className="flex items-baseline justify-between gap-2 px-4 pt-3.5 pb-3 text-base font-bold">
                    {STAGE_LABEL[stage]}
                    <span className="tabular text-2xl leading-none font-extrabold text-muted">{cards.length}</span>
                  </h2>
                  <ul className="flex flex-col gap-1.5 px-1.5 pb-1.5 md:min-h-0 md:flex-1 md:overflow-y-auto">
                    <AnimatePresence initial={false}>
                      {cards.map((a, index) => (
                        <motion.li
                          key={a.postingId}
                          layout
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.15 }}
                          // A copy that comes back while it fades out, as when an earlier move of the card answers after a later
                          // one, slides from where it was. Its focus came while it was still in view there, so once it has
                          // settled it scrolls into view again.
                          onLayoutAnimationComplete={() => keepInView(a.postingId)}
                        >
                          <Card
                            app={a}
                            index={index}
                            active={a.postingId === search.app}
                            dragging={dragging === a.postingId}
                            followFocus={followFocus?.postingId === a.postingId ? followFocus.target : null}
                            followedAt={followFocus?.postingId === a.postingId ? followFocus.at : null}
                            onOpen={() => open(a.postingId)}
                            onMove={(s) => moveByMenu(a.postingId, s)}
                            onKeyDown={(e) => onCardKey(e, a)}
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', a.postingId);
                              e.dataTransfer.effectAllowed = 'move';
                              setDragging(a.postingId);
                            }}
                            onDragEnd={() => {
                              setDragging(null);
                              setDragOver(null);
                            }}
                          />
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
      {search.app && (
        <aside
          aria-label="Application details"
          className="fixed inset-0 z-30 flex flex-col bg-bg pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] lg:static lg:p-0 lg:z-auto lg:w-[30rem] lg:shrink-0 lg:border-l lg:border-fg"
        >
          {selected ? (
            <ApplicationPanel key={selected.postingId} app={selected} onClose={() => open(undefined)} />
          ) : apps.isPending ? (
            <LoadingState />
          ) : (
            <div className="p-4">
              <p>This application does not exist.</p>
              <button
                type="button"
                className="mt-2 font-semibold underline decoration-accent decoration-2 touch:min-h-11 touch:min-w-11"
                onClick={() => open(undefined)}
              >
                Close
              </button>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}

/** The card that keeps the focus through its moves, and which of its controls takes it. */
interface FollowFocus {
  postingId: string;
  target: 'card' | 'menu';
  /** When the move happened. */
  at: number;
}

/** How long after a move the page still scrolls to the moved card when it settles, so a later read of the list does not pull
 * the page back to it while the user reads elsewhere. */
const FOLLOW_SCROLL_MS = 2000;
const scrollsWithMove = (at: number) => Date.now() - at <= FOLLOW_SCROLL_MS;

function Card({
  app,
  index,
  active,
  dragging,
  followFocus,
  followedAt,
  onOpen,
  onMove,
  onKeyDown,
  onDragStart,
  onDragEnd,
}: {
  app: ApplicationDto;
  /** The place of the card in its column. */
  index: number;
  active: boolean;
  dragging: boolean;
  followFocus: FollowFocus['target'] | null;
  followedAt: number | null;
  onOpen: () => void;
  onMove: (s: ApplicationStage) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  onDragStart: (e: DragEvent) => void;
  onDragEnd: () => void;
}) {
  const interview = app.interviewAt ? Date.parse(app.interviewAt) : NaN;
  const upcoming = Number.isFinite(interview) && interview > Date.now();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLSelectElement>(null);
  // A card that fades out of a column is not present, and is marked as leaving. When the focus is on the button or the menu
  // of such a copy of this card, the copy in the card's current column takes it, on its button or on its menu. This runs
  // after each render, as the copy may mount anew or come back while it fades out. A focus that the user moved within the
  // present copy, for example from the menu to the title, stays where the user put it.
  const present = useIsPresent();
  useEffect(() => {
    const own = followFocus === 'menu' ? menu.current : button.current;
    const el = document.activeElement;
    if (!followFocus || !present || !own || el === own) return;
    if (!(el instanceof HTMLElement) || el.dataset.card !== app.postingId || !el.closest('[data-leaving]')) return;
    own.focus();
    // The whole card scrolls into view, after a move by keyboard as after a move with the menu. On a phone the columns stack,
    // so the page moves to where the card landed, and the whole card shows, not only the edge of its menu. Where the board
    // scrolls sideways, the focus alone leaves a card that lands half in view where it is.
    root.current?.scrollIntoView({ block: 'nearest' });
  });
  // A read of the list can move the card within its column, for example a rollback, or the server's order after a move.
  // The card that keeps the focus then scrolls into view again. This runs before the layout animation moves the card from
  // its old place, so it scrolls to where the card ends up.
  const lastIndex = useRef(index);
  useLayoutEffect(() => {
    const moved = lastIndex.current !== index;
    lastIndex.current = index;
    if (!moved || !followFocus || followedAt === null || !scrollsWithMove(followedAt) || !present) return;
    const el = document.activeElement;
    if (el && (el === button.current || el === menu.current)) root.current?.scrollIntoView({ block: 'nearest' });
  }, [index]);
  return (
    <div
      ref={root}
      data-leaving={present ? undefined : ''}
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cx(
        // A card that scrolls into view keeps a little space to the edge of the page.
        'field bg-field-pink p-3 scroll-my-3',
        active && 'outline-2 outline-offset-[-2px] outline-ink',
        dragging && 'opacity-50',
        'cursor-grab active:cursor-grabbing',
      )}
    >
      <button
        ref={button}
        data-card={app.postingId}
        type="button"
        onClick={onOpen}
        onKeyDown={onKeyDown}
        aria-keyshortcuts="Shift+ArrowLeft Shift+ArrowRight"
        className="block w-full text-left touch:min-h-11"
      >
        <span className="line-clamp-2 text-[15px] leading-snug font-bold">{app.snapshot.title}</span>
        <span className="mt-0.5 block truncate text-[13px] text-muted">{app.snapshot.company}</span>
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        {app.totalScore !== null && (
          <span className="tabular bg-ink px-1.5 text-sm leading-6 font-extrabold text-field-pink">
            {app.totalScore}
            <span className="sr-only"> score</span>
          </span>
        )}
        {app.linkStatus === 'expired' && <Badge tone="warn">Link expired</Badge>}
        <span>Applied {dateOnly(app.appliedAt)}</span>
      </div>
      {app.interviewAt && (
        <p className={cx('mt-1.5 text-xs', upcoming ? 'font-bold' : 'text-muted')}>
          {upcoming ? 'Interview' : 'Interview was'} {dateTime(app.interviewAt)}
        </p>
      )}
      <label className="mt-2 block text-xs">
        {/*
          28px with a mouse. The Select's own touch:h-11 and 16px text stay, because cx merges by variant.
          8px left and 24px right padding, like the bulk bar's select, leave "Withdrawn" room beside the chevron in the narrowest column.
        */}
        <Select
          ref={menu}
          data-card={app.postingId}
          className="h-7 w-full py-0 pr-6 pl-2 text-xs"
          value={app.stage}
          onChange={(e) => onMove(e.target.value as ApplicationStage)}
          aria-label={`Stage of ${app.snapshot.title}`}
        >
          {APPLICATION_STAGES.map((s) => (
            <option key={s} value={s}>
              {STAGE_LABEL[s]}
            </option>
          ))}
        </Select>
      </label>
    </div>
  );
}
