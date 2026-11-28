import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { Toaster, getLastUndo, onUndone, resetToastsForTests, showToast, showUndoToast, undoLast, useLastUndo } from './toast';
import { useBottomBar } from './useBottomBar';

beforeEach(() => resetToastsForTests());
afterEach(() => {
  resetToastsForTests();
  vi.useRealTimers();
});

const rootVar = () => document.documentElement.style.getPropertyValue('--bottom-bar');

/** A bar at the bottom edge. jsdom has no layout, so the bar reports the height it is given. */
function Bar({ height }: { height: number | (() => number) }) {
  const ref = useRef<HTMLDivElement>(null);
  useBottomBar(ref);
  return (
    <div
      ref={(el) => {
        ref.current = el;
        if (el) Object.defineProperty(el, 'offsetHeight', { configurable: true, get: typeof height === 'function' ? height : () => height });
      }}
    />
  );
}

describe('toaster offset', () => {
  it('stands above the bar at the bottom edge by adding --bottom-bar to its offset', () => {
    const { rerender } = render(
      <>
        <Toaster />
        <Bar height={56} />
      </>,
    );
    expect(rootVar()).toBe('56px');
    const toaster = document.querySelector<HTMLElement>('[data-toaster]')!;
    expect(toaster.className).toContain('mb-[calc(0.75rem+var(--bottom-bar,0px))]');
    expect(toaster.className).toContain('sm:mb-[calc(1.25rem+var(--bottom-bar,0px))]');

    // The bar goes, and the toasts go back down.
    rerender(<Toaster />);
    expect(rootVar()).toBe('');
  });

  it('follows the height of the bar when it resizes', () => {
    const observers: Array<() => void> = [];
    const original = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(cb: () => void) {
        observers.push(cb);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    try {
      let height = 56;
      render(<Bar height={() => height} />);
      expect(rootVar()).toBe('56px');
      height = 90;
      act(() => observers.forEach((cb) => cb()));
      expect(rootVar()).toBe('90px');
    } finally {
      globalThis.ResizeObserver = original;
    }
  });

  it('takes the bar that mounted last, and the earlier bar again when that one goes', () => {
    const { rerender } = render(
      <>
        <Bar height={52} key="bulk" />
      </>,
    );
    expect(rootVar()).toBe('52px');
    rerender(
      <>
        <Bar height={52} key="bulk" />
        <Bar height={78} key="detail" />
      </>,
    );
    expect(rootVar()).toBe('78px');
    rerender(
      <>
        <Bar height={52} key="bulk" />
      </>,
    );
    expect(rootVar()).toBe('52px');
  });

  it('gives the undo button 44px height and at least 64px width, the close button 44 by 44px, and 16px between them', () => {
    render(<Toaster />);
    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 1”.', undo: async () => {} }));
    const toast = screen.getByRole('status');
    const undo = within(toast).getByRole('button', { name: 'Undo' });
    const close = within(toast).getByRole('button', { name: 'Close message' });
    expect(undo).toHaveClass('h-11', 'min-w-16');
    expect(close).toHaveClass('size-11');
    expect(undo.parentElement).toBe(close.parentElement);
    expect(undo.parentElement).toHaveClass('gap-4');
  });
});

describe('undo store', () => {
  it('lets the u key path and a store reader see the same entry, and a new undoable action of the same kind replaces it', async () => {
    const first = vi.fn(async () => {});
    const second = vi.fn(async () => {});
    const { result } = renderHook(() => useLastUndo('triage'));
    expect(result.current).toBeNull();

    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 1”.', undo: first, returnTo: 'p1' }));
    expect(result.current).toMatchObject({ kind: 'triage', message: 'Dismissed “Job 1”.', toastShown: true, returnTo: 'p1' });
    expect(getLastUndo('triage')).toBe(result.current);

    act(() => void showUndoToast({ kind: 'triage', message: 'Saved “Job 2”.', undo: second }));
    expect(result.current).toMatchObject({ kind: 'triage', message: 'Saved “Job 2”.', toastShown: true });
    expect(result.current).not.toHaveProperty('returnTo');
    expect(getLastUndo('triage')).toBe(result.current);

    // The u key runs the entry the reader sees, the second one.
    let done = false;
    await act(async () => {
      done = await undoLast();
    });
    expect(done).toBe(true);
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(result.current).toBeNull();
    expect(await undoLast('triage')).toBe(false);
  });

  it('keeps the latest undo of each kind, so a stage move neither replaces the triage undo nor runs in its place', async () => {
    vi.useFakeTimers();
    const triage = vi.fn(async () => {});
    const stage = vi.fn(async () => {});
    const { result } = renderHook(() => ({ triage: useLastUndo('triage'), stage: useLastUndo('stage'), any: useLastUndo() }));
    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 1”.', undo: triage }));
    act(() => void showUndoToast({ kind: 'stage', message: 'Moved to Interview.', undo: stage }));
    expect(result.current.triage).toMatchObject({ kind: 'triage', message: 'Dismissed “Job 1”.' });
    expect(result.current.stage).toMatchObject({ kind: 'stage', message: 'Moved to Interview.' });
    // Without a kind, the newest of all kinds.
    expect(result.current.any).toBe(result.current.stage);

    // Both toasts close. The triage entry stays reachable without its toast.
    act(() => void vi.advanceTimersByTime(8000));
    expect(result.current.triage).toMatchObject({ message: 'Dismissed “Job 1”.', toastShown: false });

    await act(async () => void (await undoLast('triage')));
    expect(triage).toHaveBeenCalledTimes(1);
    expect(stage).not.toHaveBeenCalled();
    expect(result.current.triage).toBeNull();
    expect(result.current.stage).toMatchObject({ message: 'Moved to Interview.' });
    expect(await undoLast('triage')).toBe(false);
  });

  it('runs an undo at most once, from its toast and from the u key', async () => {
    const undo = vi.fn(async () => {});
    const user = userEvent.setup();
    render(<Toaster />);
    act(() => void showUndoToast({ kind: 'triage', message: 'Saved “Job 1”.', undo }));
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByText('Saved “Job 1”.')).not.toBeInTheDocument());
    expect(await undoLast()).toBe(false);
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it('keeps the latest entry after its toast closes, and marks the toast as closed', async () => {
    vi.useFakeTimers();
    const undo = vi.fn(async () => {});
    const { result } = renderHook(() => useLastUndo());
    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 1”.', undo }));
    act(() => void vi.advanceTimersByTime(8000));
    expect(result.current).toMatchObject({ message: 'Dismissed “Job 1”.', toastShown: false });
    await act(async () => void (await undoLast()));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(result.current).toBeNull();
  });

  it('keeps the toast state of the latest entry when an older toast closes', async () => {
    const user = userEvent.setup();
    const { result } = renderHook(() => useLastUndo());
    render(<Toaster />);
    act(() => {
      showUndoToast({ kind: 'triage', message: 'First.', undo: async () => {} });
      showUndoToast({ kind: 'triage', message: 'Second.', undo: async () => {} });
    });
    const first = screen.getByText('First.').closest('[role="status"]') as HTMLElement;
    await user.click(within(first).getByRole('button', { name: 'Close message' }));
    expect(result.current).toMatchObject({ message: 'Second.', toastShown: true });
    const second = screen.getByText('Second.').closest('[role="status"]') as HTMLElement;
    await user.click(within(second).getByRole('button', { name: 'Close message' }));
    expect(result.current).toMatchObject({ message: 'Second.', toastShown: false });
  });

  it('marks the toast as closed when newer messages push it out', () => {
    const { result } = renderHook(() => useLastUndo());
    act(() => void showUndoToast({ kind: 'triage', message: 'Saved “Job 1”.', undo: async () => {} }));
    act(() => {
      for (let i = 0; i < 4; i++) showToast({ message: `Note ${i}`, tone: 'info' });
    });
    expect(result.current).toMatchObject({ message: 'Saved “Job 1”.', toastShown: false });
  });

  it('lets the user try a failed undo again, from the u key path and the store, with its toast closed', async () => {
    let fail = true;
    const undo = vi.fn(async () => {
      if (fail) throw new Error('Undo failed.');
    });
    const { result } = renderHook(() => useLastUndo('triage'));
    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 1”.', undo, returnTo: 'p1' }));

    await act(async () => void (await undoLast('triage')));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ kind: 'triage', message: 'Dismissed “Job 1”.', toastShown: false, returnTo: 'p1' });

    fail = false;
    let done = false;
    await act(async () => {
      done = await undoLast('triage');
    });
    expect(done).toBe(true);
    expect(undo).toHaveBeenCalledTimes(2);
    expect(result.current).toBeNull();
    expect(await undoLast('triage')).toBe(false);
  });

  it('keeps the newer undo of the same kind when an older undo fails while the newer action is taken', async () => {
    let reject: (e: Error) => void = () => {};
    const first = vi.fn(() => new Promise<void>((_resolve, r) => (reject = r)));
    const { result } = renderHook(() => useLastUndo('triage'));
    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 1”.', undo: first }));
    let running: Promise<boolean> = Promise.resolve(false);
    act(() => void (running = undoLast('triage')));
    act(() => void showUndoToast({ kind: 'triage', message: 'Saved “Job 2”.', undo: async () => {} }));
    await act(async () => {
      reject(new Error('Undo failed.'));
      await running;
    });
    expect(result.current).toMatchObject({ message: 'Saved “Job 2”.' });
  });

  it('puts a failed undo back when only an undo of another kind came meanwhile', async () => {
    let reject: (e: Error) => void = () => {};
    const { result } = renderHook(() => useLastUndo('triage'));
    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 1”.', undo: () => new Promise<void>((_resolve, r) => (reject = r)) }));
    let running: Promise<boolean> = Promise.resolve(false);
    act(() => void (running = undoLast('triage')));
    act(() => void showUndoToast({ kind: 'stage', message: 'Moved to Offer.', undo: async () => {} }));
    await act(async () => {
      reject(new Error('Undo failed.'));
      await running;
    });
    expect(result.current).toMatchObject({ message: 'Dismissed “Job 1”.', toastShown: false });
  });

  it('holds the postings of a triage in its entry, and tells listeners whether focus was on the Undo that ran', async () => {
    const seen: Array<{ ids: readonly string[] | undefined; onUndo: boolean; focused: Element | null }> = [];
    onUndone((e, f) => seen.push({ ids: e.postingIds, onUndo: f.onUndo, focused: f.focused }));
    const user = userEvent.setup();
    render(
      <>
        <Toaster />
        <button type="button">Elsewhere</button>
        {/* As the undo control of the job list runs it. */}
        <button type="button" onClick={(e) => void undoLast('triage', e.currentTarget)}>
          Undo control
        </button>
      </>,
    );
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    const control = screen.getByRole('button', { name: 'Undo control' });

    // The Undo of the message, with focus on it. The undo ends after the message has gone, and focus with it.
    let reverted!: () => void;
    const revert = new Promise<void>((r) => (reverted = r));
    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed 2 postings.', undo: () => revert, postingIds: ['p1', 'p2'] }));
    expect(getLastUndo('triage')).toMatchObject({ postingIds: ['p1', 'p2'] });
    const undo = within(screen.getByRole('status')).getByRole('button', { name: 'Undo' });
    await user.click(undo);
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument(), { timeout: 3000 });
    expect(document.activeElement).toBe(document.body);
    reverted();
    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]).toEqual({ ids: ['p1', 'p2'], onUndo: true, focused: undo });

    // The u key, with focus on another control.
    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 3”.', undo: async () => {}, postingIds: ['p3'] }));
    act(() => elsewhere.focus());
    await act(async () => void (await undoLast('triage')));
    expect(seen[1]).toEqual({ ids: ['p3'], onUndo: false, focused: elsewhere });

    // The undo control, with focus on it.
    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 4”.', undo: async () => {}, postingIds: ['p4'] }));
    await user.click(control);
    await waitFor(() => expect(seen).toHaveLength(3));
    expect(seen[2]).toEqual({ ids: ['p4'], onUndo: true, focused: control });

    // A click that leaves focus on the page, as in Safari, which does not focus a button on a click. It counts as on the Undo,
    // because the button ran it.
    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 5”.', undo: async () => {}, postingIds: ['p5'] }));
    act(() => control.blur());
    await act(async () => void (await undoLast('triage', control)));
    expect(seen[3]).toEqual({ ids: ['p5'], onUndo: true, focused: document.body });
  });

  it('counts a click on the Undo of a message as on the Undo also when the click does not focus it, as in Safari', async () => {
    const seen: boolean[] = [];
    onUndone((_e, f) => seen.push(f.onUndo));
    render(<Toaster />);
    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 1”.', undo: async () => {}, postingIds: ['p1'] }));
    const undo = within(screen.getByRole('status')).getByRole('button', { name: 'Undo' });
    // A bare click event moves no focus.
    act(() => undo.click());
    expect(document.activeElement).toBe(document.body);
    await waitFor(() => expect(seen).toEqual([true]));
  });

  it('counts the u key as on the Undo while focus is on the Undo of the message it undoes', async () => {
    const seen: boolean[] = [];
    onUndone((_e, f) => seen.push(f.onUndo));
    render(<Toaster />);
    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 1”.', undo: async () => {}, postingIds: ['p1'] }));
    const undo = within(screen.getByRole('status')).getByRole('button', { name: 'Undo' });
    act(() => undo.focus());
    await act(async () => void (await undoLast('triage')));
    expect(seen).toEqual([true]);
  });

  it.each([
    {
      focus: 'the Undo of a stage message',
      other: () => void showUndoToast({ kind: 'stage', message: 'Moved to Offer.', undo: async () => {} }),
      name: 'Moved to Offer.',
    },
    {
      focus: 'the Undo of an older triage message',
      other: () => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 0”.', undo: async () => {}, postingIds: ['p0'] }),
      name: 'Dismissed “Job 0”.',
    },
  ])('does not count the u key as on the Undo while focus is on $focus', async ({ other, name }) => {
    const seen: boolean[] = [];
    onUndone((_e, f) => seen.push(f.onUndo));
    render(<Toaster />);
    act(other);
    act(() => void showUndoToast({ kind: 'triage', message: 'Dismissed “Job 1”.', undo: async () => {}, postingIds: ['p1'] }));
    // Focus is on the Undo of the other message, and the u key runs the latest triage undo.
    const otherUndo = within(screen.getByText(name).closest('[role="status"]') as HTMLElement).getByRole('button', { name: 'Undo' });
    act(() => otherUndo.focus());
    await act(async () => void (await undoLast('triage')));
    expect(seen).toEqual([false]);
  });

  it('tells listeners after an undo has reverted its action, and not when it failed', async () => {
    const seen: string[] = [];
    const stop = onUndone((e) => seen.push(`${e.message} ${e.returnTo ?? '-'}`));
    showUndoToast({ kind: 'triage', message: 'Dismissed “Job 1”.', undo: async () => {}, returnTo: 'p1' });
    await undoLast();
    showUndoToast({
      kind: 'triage',
      message: 'Dismissed “Job 2”.',
      undo: async () => {
        throw new Error('Undo failed.');
      },
    });
    // A failed undo still counts as run: the u key does not say "Nothing to undo".
    expect(await undoLast()).toBe(true);
    stop();
    showUndoToast({ kind: 'triage', message: 'Dismissed “Job 3”.', undo: async () => {} });
    await undoLast();
    expect(seen).toEqual(['Dismissed “Job 1”. p1']);
  });
});
