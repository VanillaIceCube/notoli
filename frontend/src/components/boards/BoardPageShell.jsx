import { Box, Button, Container, Divider, Paper, Skeleton, Typography } from '@mui/material';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import { Link } from 'react-router';
import Add from '@mui/icons-material/Add';
import PullToRefreshIndicator from '../app-core/PullToRefreshIndicator';
import RequestStatus from '../app-core/RequestStatus';

export default function BoardPageShell({
  paperRef,
  title,
  fallbackTitle,
  loading,
  loadingLabel,
  loadingIcon,
  backToBoard,
  error,
  onRetry,
  hasContent = false,
  gestureRef,
  isPulling,
  refreshReady,
  isRefreshing,
  children,
}) {
  const showLoading = loading && !hasContent && !isRefreshing;
  const showContent = hasContent || isRefreshing || (!loading && !error);

  return (
    <Container
      ref={gestureRef}
      component="main"
      maxWidth="sm"
      sx={{
        minHeight: { xs: 'calc(100dvh - 56px)', sm: 'calc(100dvh - 64px)' },
        pb: 2,
        px: { xs: 1.25, sm: 3 },
      }}
    >
      <Paper
        ref={paperRef}
        variant="notebook"
        sx={{ '--margin-x': '50px', px: 1.5, pb: showContent ? 0 : 1.5 }}
      >
        <PullToRefreshIndicator
          isPulling={isPulling}
          refreshReady={refreshReady}
          isRefreshing={isRefreshing}
        />
        <NotebookHeader title={title} fallbackTitle={fallbackTitle} />
        {showLoading && !error && (
          <>
            <RequestStatus>{loadingLabel || 'Loading…'}</RequestStatus>
            {['55%', '34%'].map((width) => (
              <Box
                key={width}
                aria-hidden="true"
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  minHeight: 48,
                  borderTop: 1,
                  borderColor: 'divider',
                  '& svg': { opacity: 0.45 },
                }}
              >
                <RowMarker>{loadingIcon}</RowMarker>
                <Skeleton
                  variant="rounded"
                  width={width}
                  height={10}
                  sx={{ borderRadius: 5, bgcolor: 'currentColor', opacity: 0.14 }}
                  animation={false}
                />
              </Box>
            ))}
          </>
        )}
        {error && <RequestStatus error>{error}</RequestStatus>}
        {error && onRetry && (
          <>
            <Divider />
            <Button
              variant="boardRowAction"
              startIcon={<ReplayRounded />}
              onClick={onRetry}
              disabled={loading}
            >
              Retry
            </Button>
          </>
        )}
        {error && backToBoard && (
          <>
            <Divider />
            <Button
              variant="boardRowAction"
              startIcon={<ArrowBackRounded />}
              component={Link}
              to={backToBoard}
            >
              Back to board
            </Button>
          </>
        )}
        {showContent && children}
      </Paper>
    </Container>
  );
}

export function NotebookHeader({ title, fallbackTitle, children }) {
  return (
    <Box
      component="header"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        pl: 'var(--row-indent)',
        py: 2,
        borderBottom: 1,
        borderColor: 'divider',
      }}
    >
      <Typography
        component="h1"
        aria-label={title ? undefined : fallbackTitle}
        data-testid="board-page-title"
        sx={{
          flex: 1,
          minWidth: 0,
          overflowWrap: 'anywhere',
          fontSize: '1.75rem',
          fontWeight: 650,
          letterSpacing: '-0.025em',
          minHeight: 42,
        }}
      >
        {title}
      </Typography>
      {children}
    </Box>
  );
}

export function RowMarker({ children }) {
  return (
    <Box
      component="span"
      aria-hidden="true"
      sx={{
        width: 38,
        flexShrink: 0,
        mr: '12px',
        display: 'grid',
        placeItems: 'center',
        fontSize: '0.8125rem',
        fontVariantNumeric: 'tabular-nums',
        color: 'text.secondary',
      }}
    >
      {children}
    </Box>
  );
}

export function BoardRowAction({ reordering, onDone, onAdd, children }) {
  return (
    <Button
      variant="boardRowAction"
      startIcon={reordering ? undefined : <Add />}
      sx={reordering ? { pl: '50px' } : undefined}
      onClick={reordering ? onDone : onAdd}
    >
      {reordering ? 'Done reordering' : children}
    </Button>
  );
}
