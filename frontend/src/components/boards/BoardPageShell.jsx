// Shared board page frame for title, pull-to-refresh offset, loading/error states, and row content.
import { Box, Collapse, Container, Paper, Stack, Typography, useMediaQuery } from '@mui/material';
import Divider from '@mui/material/Divider';
import PullToRefreshIndicator from '../app-core/PullToRefreshIndicator';

export default function BoardPageShell({
  title,
  fallbackTitle,
  loading,
  error,
  hasContent = false,
  gestureRef,
  pullDistance,
  refreshReady,
  isRefreshing,
  children,
}) {
  const showLoading = loading && !hasContent && !isRefreshing;
  const showContent = hasContent || isRefreshing || (!loading && !error);
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  return (
    <Container
      ref={gestureRef}
      component="main"
      maxWidth="sm"
      sx={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        minHeight: { xs: 'calc(100dvh - 56px)', sm: 'calc(100dvh - 64px)' },
        py: 2,
        pt: 0.5,
      }}
    >
      <Paper
        elevation={3}
        sx={{
          px: 1.5,
          pt: 1.5,
          pb: 1.5,
          width: '100%',
        }}
      >
        <Box>
          <PullToRefreshIndicator
            pullDistance={pullDistance}
            refreshReady={refreshReady}
            isRefreshing={isRefreshing}
          />
          <Box
            sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1.5 }}
          >
            <Box sx={{ width: 40 }} />
            <Typography
              component="h1"
              aria-label={title ? undefined : fallbackTitle}
              variant="h4"
              align="center"
              gutterBottom
              data-testid="board-page-title"
              sx={{
                fontWeight: 'bold',
                color: 'primary.main',
                lineHeight: 1.235,
                minHeight: '2.625rem',
              }}
            >
              {title}
            </Typography>
            <Box sx={{ width: 40 }} />
          </Box>

          {showLoading && <Typography align="center"> Loading... </Typography>}

          <Collapse in={Boolean(error)} timeout={reduceMotion ? 0 : 180} unmountOnExit>
            <Typography color="error" align="center">
              Error: {error}
            </Typography>
          </Collapse>

          <Divider variant="strong" sx={{ mb: 1 }} />
          {showContent && <Stack spacing={1}>{children}</Stack>}
        </Box>
      </Paper>
    </Container>
  );
}
