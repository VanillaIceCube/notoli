import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { Button, Container, Paper, Typography } from '@mui/material';
import { useSessionGuard } from '../../hooks/authentication/useSession';
import { getPreferredBoardId } from '../../services/boards/lastBoard';

export default function BoardHomeRedirect({ boardList, showSnackbar, onOpenVisibility }) {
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
    if (loadError) {
      handledRef.current = true;
      showSnackbar(
        'error',
        Number.isInteger(loadError.status) ? 'Board load failed :(' : 'Network error :(',
      );
      return;
    }
    const boardId = getPreferredBoardId(boards);
    if (boardId) {
      handledRef.current = true;
      navigate(`/board/${boardId}`, { replace: true });
    }
  }, [boards, loading, loadError, retry, navigate, isCurrentSession, showSnackbar]);

  if (loading || loadError || boards.length) return null;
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
