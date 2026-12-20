import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchBoards } from '../../services/boards/notoliApiClient';
import { boardPreferenceUserKey } from '../../services/boards/lastBoard';
import useSession, { useSessionGuard } from '../authentication/useSession';

function readOrder(key) {
  if (!key) return [];
  try {
    const ids = JSON.parse(localStorage.getItem(key));
    return Array.isArray(ids) ? ids.filter(Number.isSafeInteger) : [];
  } catch {
    return [];
  }
}

export default function useBoardList() {
  const session = useSession();
  const { accessToken } = session;
  const account = boardPreferenceUserKey(session);
  const orderKey = account && `notoli:boardOrder:${account}`;
  const [order, setOrder] = useState(() => readOrder(orderKey));
  const isCurrentSession = useSessionGuard();
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(Boolean(accessToken));
  const [loadError, setLoadError] = useState(null);
  const pendingChangesRef = useRef(null);

  useEffect(() => {
    if (!orderKey) return;
    function syncOrder(event) {
      if (event.key === orderKey || event.key === null) setOrder(readOrder(orderKey));
    }
    window.addEventListener('storage', syncOrder);
    return () => window.removeEventListener('storage', syncOrder);
  }, [orderKey]);

  const loadBoards = useCallback(async () => {
    if (!accessToken) {
      setBoards([]);
      setLoadError(null);
      setLoading(false);
      return;
    }

    // Replay successful drawer mutations over a list request that started earlier.
    const changes = [];
    pendingChangesRef.current = changes;
    const isCurrent = () => pendingChangesRef.current === changes && isCurrentSession();
    setLoading(true);
    setLoadError(null);
    try {
      const result = await fetchBoards();
      if (isCurrent()) setBoards(changes.reduce((list, apply) => apply(list), result));
    } catch (error) {
      if (isCurrent()) setLoadError(error);
    } finally {
      if (isCurrent()) {
        pendingChangesRef.current = null;
        setLoading(false);
      }
    }
  }, [accessToken, isCurrentSession]);

  useEffect(() => {
    loadBoards();
    return () => {
      pendingChangesRef.current = null;
    };
  }, [loadBoards]);

  function updateBoards(apply) {
    if (!isCurrentSession()) return;
    pendingChangesRef.current?.push(apply);
    setBoards(apply);
    setLoadError(null);
  }

  // Only rank the current API result. New boards follow the saved ones in server order.
  const orderedBoards = useMemo(() => {
    if (!order.length) return boards;
    const positions = new Map(order.map((id, index) => [id, index]));
    return [...boards].sort(
      (a, b) => (positions.get(a.id) ?? order.length) - (positions.get(b.id) ?? order.length),
    );
  }, [boards, order]);

  function moveBoard(id, overId) {
    if (!isCurrentSession() || !orderKey) return false;
    const ids = orderedBoards.map((board) => board.id);
    const from = ids.indexOf(id);
    const to = ids.indexOf(overId);
    if (from < 0 || to < 0 || from === to) return false;
    ids.splice(from, 1);
    ids.splice(to, 0, id);
    try {
      localStorage.setItem(orderKey, JSON.stringify(ids));
    } catch {
      return false;
    }
    setOrder(ids);
    return true;
  }

  return { boards: orderedBoards, loading, loadError, updateBoards, moveBoard, retry: loadBoards };
}
