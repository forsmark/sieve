import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { ApplicationDto } from '../../../../shared/api';
import type { ApplicationStage } from '../../../../shared/schemas';
import { api } from '../../api/endpoints';
import { qk } from '../../api/keys';
import { errorText } from '../../api/client';
import { showToast, showUndoToast, toastError } from '../../lib/toast';

export const STAGE_LABEL: Record<ApplicationStage, string> = {
  applied: 'Applied',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

/** The key of every stage move, so a move can tell whether others are still on their way. */
const MOVE_KEY = ['moveApplication'] as const;

/**
 * The number of the latest move started for each card. A later move has a larger number. The entry stays after the move
 * settles, so a failure of an earlier move still sees that a later one came after it, also once that one is stored.
 */
const latestMove = new Map<string, number>();
let nextMove = 1;

interface MoveContext {
  from: ApplicationStage | undefined;
  /** The card that came right after it in its column before the move, or null when it came last. */
  next: string | null;
  /** The place of the card among the cards of its column before the move. */
  place: number;
  move: number;
}

/** Puts `card` back into column `stage` before `next`, or at `place` among that column's cards when `next` has left it. */
function putBack(list: ApplicationDto[], card: ApplicationDto, stage: ApplicationStage, next: string | null, place: number): ApplicationDto[] {
  const rest = list.filter((a) => a !== card);
  const column = rest.filter((a) => a.stage === stage);
  const before = next === null ? undefined : (column.find((a) => a.postingId === next) ?? column[place]);
  const at = before ? rest.indexOf(before) : column.length > 0 ? rest.indexOf(column[column.length - 1]!) + 1 : rest.length;
  return [...rest.slice(0, at), { ...card, stage }, ...rest.slice(at)];
}

/**
 * Changes the stage with an optimistic move. On error the card returns to its column at once. The rollback touches only the
 * card that failed, so moves of other cards that are still on their way keep their place.
 * When the last move on its way settles, the list is read again, so the board ends up as the server holds it, also when an
 * earlier move of the same card failed after a later one was stored. A read that starts while moves are on their way could
 * answer before they are stored and overwrite them. A move that starts cancels a read that waits, and reads again itself
 * when it settles last, so no read is lost.
 * After a move the toast names the new stage and offers Undo, from the stage menu, by drag and by keyboard alike.
 * The undo sends the earlier stage with the same request, so the stage history records it like any move.
 */
export function useMoveApplication() {
  const qc = useQueryClient();
  return useMutation<ApplicationDto, unknown, { id: string; stage: ApplicationStage }, MoveContext>({
    mutationKey: MOVE_KEY,
    mutationFn: ({ id, stage }) => api.updateApplication(id, { stage }),
    onMutate: async ({ id, stage }) => {
      const move = nextMove++;
      latestMove.set(id, move);
      await qc.cancelQueries({ queryKey: qk.applications });
      const before = qc.getQueryData<ApplicationDto[]>(qk.applications) ?? [];
      const from = before.find((a) => a.postingId === id)?.stage;
      const column = before.filter((a) => a.stage === from);
      const place = column.findIndex((a) => a.postingId === id);
      const next = column[place + 1]?.postingId ?? null;
      // The server lists the latest change first, so the moved card goes to the top of its new column at once. A later read of
      // the list then leaves it there, and the card that keeps the focus does not jump out of view.
      qc.setQueryData<ApplicationDto[]>(qk.applications, (list) => {
        const moved = list?.find((a) => a.postingId === id);
        return list && moved ? [{ ...moved, stage }, ...list.filter((a) => a !== moved)] : list;
      });
      return { from, next, place, move };
    },
    onError: (err, { id }, ctx) => {
      const from = ctx?.from;
      // The card returns to its earlier column, at its earlier place there. After a later move of the same card, on its way
      // or stored, the card stays where that move put it: its answer or the read of the list after it settles the card.
      if (from && ctx && latestMove.get(id) === ctx.move) {
        qc.setQueryData<ApplicationDto[]>(qk.applications, (list) => {
          const card = list?.find((a) => a.postingId === id);
          return list && card ? putBack(list, card, from, ctx.next, ctx.place) : list;
        });
      }
      toastError(`The card could not be moved. ${errorText(err)}`);
    },
    onSuccess: (updated, { id, stage }, ctx) => {
      writeApplication(qc, updated);
      const from = ctx?.from;
      if (!from || from === stage) return;
      showUndoToast({
        kind: 'stage',
        message: `Moved to ${STAGE_LABEL[stage]}.`,
        undo: async () => {
          try {
            writeApplication(qc, await api.updateApplication(id, { stage: from }));
          } catch (err) {
            toastError(`Undo failed. ${errorText(err)}`);
            throw err;
          } finally {
            void qc.invalidateQueries({ queryKey: qk.applicationEvents(id) });
            void qc.invalidateQueries({ queryKey: qk.status });
          }
        },
      });
    },
    onSettled: (_d, _e, { id }) => {
      void qc.invalidateQueries({ queryKey: qk.applicationEvents(id) });
      void qc.invalidateQueries({ queryKey: qk.status });
      // This move still counts as on its way while it settles, so 1 means no other move is.
      if (qc.isMutating({ mutationKey: MOVE_KEY }) === 1) void qc.invalidateQueries({ queryKey: qk.applications });
    },
  });
}

/** Puts the application the server returned into the board's list. */
export function writeApplication(qc: QueryClient, updated: ApplicationDto): void {
  qc.setQueryData<ApplicationDto[]>(qk.applications, (list) => list?.map((a) => (a.postingId === updated.postingId ? updated : a)));
}

/**
 * Removes the application of a posting. The posting returns to "saved". The board and the job list share it,
 * so both show the same message and refresh the same data. A removal has no undo.
 */
/** `onRemoved` runs with the mutation's own success, so it runs also when the component that asked has unmounted. */
export function useRemoveApplication({ onRemoved }: { onRemoved?: () => void } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (postingId: string) => api.removeApplication(postingId),
    onSuccess: (_r, postingId) => {
      qc.setQueryData<ApplicationDto[]>(qk.applications, (list) => list?.filter((a) => a.postingId !== postingId));
      void qc.invalidateQueries({ queryKey: qk.postingsAll });
      void qc.invalidateQueries({ queryKey: qk.posting(postingId) });
      void qc.invalidateQueries({ queryKey: qk.status });
      showToast({ message: 'Application removed. The posting is saved in the job list.', tone: 'info' });
      onRemoved?.();
    },
    onError: (e) => toastError(errorText(e)),
  });
}
