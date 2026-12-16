import RequestStatus from '../app-core/RequestStatus';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { Button, Container, Paper, Typography } from '@mui/material';
import { useSessionGuard } from '../../hooks/authentication/useSession';
import { getPreferredBoardId } from '../../services/boards/lastBoard';

export default function BoardHomeRedirect({ boardList, onOpenVisibility }) {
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
    if (loadError) return;
    const boardId = getPreferredBoardId(boards);
    if (boardId) {
      handledRef.current = true;
      navigate(`/board/${boardId}`, { replace: true });
    }
  }, [boards, loading, loadError, retry, navigate, isCurrentSession]);

  if (loading || loadError) {
    return (
      <Container maxWidth="sm" sx={{ py: 3 }}>
        <Paper sx={{ p: 2 }}>
          {loading ? (
            <RequestStatus>Loading boards…</RequestStatus>
          ) : (
            <RequestStatus onRetry={retry}>Couldn’t load boards.</RequestStatus>
          )}
        </Paper>
      </Container>
    );
  }
  if (boards.length) return null;
  return (
    <Container maxWidth="sm">
      <Paper sx={{ p: 2 }}>
        <Typography>No boards in your view.</Typography>
        <Button onClick={onOpenVisibility} aria-haspopup="dialog">
          Board/List Visibility
        </Button>
      </Paper>
    </Container>
  );
}
