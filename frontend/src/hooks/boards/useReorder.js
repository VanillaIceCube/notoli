import { useLayoutEffect, useRef } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import useSession, { useSessionGuard } from '../authentication/useSession';

function moveVisibleRow(rows, visibleRows, from, to) {
  const moved = arrayMove(visibleRows, from, to);
  if (visibleRows === rows) return moved;

  // Auto-hidden tasks still occupy slots in the full order sent to the server.
  const visibleIds = new Set(visibleRows.map((row) => row.id));
  let index = 0;
  return rows.map((row) => (visibleIds.has(row.id) ? moved[index++] : row));
}

export default function useReorder({
  active,
  collectionId,
  rows,
  visibleRows = rows,
  setRows,
  setError,
  save,
}) {
  const { accessToken } = useSession();
  const isCurrent = useSessionGuard({ trackLocation: true });
  const pendingRef = useRef(null);

  useLayoutEffect(() => {
    return () => {
      pendingRef.current = null;
    };
  }, [active, collectionId, isCurrent]);

  return async function onDragEnd({ active: dragged, over }) {
    if (!active || !accessToken || !isCurrent() || !over || dragged.id === over.id) return;
    const from = visibleRows.findIndex((row) => row.id === dragged.id);
    const to = visibleRows.findIndex((row) => row.id === over.id);
    if (from < 0 || to < 0) return;

    const next = moveVisibleRow(rows, visibleRows, from, to);
    setRows(next);
    setError(null);

    // Only the first drop drains the queue. Later drops already contain the full order.
    if (pendingRef.current) {
      pendingRef.current.push(next);
      return;
    }
    const queue = [next];
    pendingRef.current = queue;
    let confirmed = rows;
    while (queue.length) {
      const order = queue.shift();
      let failure;
      try {
        confirmed = await save(
          collectionId,
          order.map((row) => row.id),
        );
      } catch (error) {
        failure = error;
      }
      if (pendingRef.current !== queue) return;
      if (!isCurrent()) {
        pendingRef.current = null;
        return;
      }
      if (queue.length) continue;

      pendingRef.current = null;
      if (failure) setError(failure.message);
      // Don't replace edits made after leaving reorder mode.
      setRows((current) => (current === order ? confirmed : current));
    }
  };
}
