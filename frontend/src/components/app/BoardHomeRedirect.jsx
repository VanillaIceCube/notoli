import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { useSessionGuard } from '../../hooks/authentication/useSession';
import { getPreferredBoardId } from '../../services/boards/lastBoard';

export default function BoardHomeRedirect({ boardList, setDrawerOpen }) {
  const navigate = useNavigate();
  const isCurrentSession = useSessionGuard();
  const handledRef = useRef(false);
  const { boards, loading, loadError, retry } = boardList;
  const failedBeforeArrivalRef = useRef(Boolean(loadError));

  useEffect(() => {
    if (loading || handledRef.current || !isCurrentSession()) return;
    if (loadError && failedBeforeArrivalRef.current) {
      failedBeforeArrivalRef.current = false;
      retry();
      return;
    }
    const boardId = !loadError && getPreferredBoardId(boards);
    if (boardId) {
      handledRef.current = true;
      navigate(`/board/${boardId}`, { replace: true });
    } else {
      setDrawerOpen(true);
    }
  }, [boards, loading, loadError, retry, navigate, isCurrentSession, setDrawerOpen]);

  useEffect(() => () => setDrawerOpen(false), [setDrawerOpen]);

  return null;
}
