import { Alert, Button, CircularProgress, Stack, Typography } from '@mui/material';

export default function RequestStatus({
  children,
  onRetry,
  error = Boolean(onRetry),
  disabled = false,
}) {
  if (!error) {
    return (
      <Stack direction="row" spacing={1.5} role="status" sx={{ alignItems: 'center', py: 1.5 }}>
        <CircularProgress size={18} aria-hidden="true" />
        <Typography variant="body2">{children}</Typography>
      </Stack>
    );
  }

  return (
    <Alert
      severity="error"
      sx={{
        alignItems: 'center',
        borderRadius: 2,
        px: 1.5,
        color: '#792d21',
        bgcolor: 'rgb(169 58 31 / 8%)',
        border: '1px solid rgb(169 58 31 / 26%)',
        '& .MuiAlert-icon': { color: 'inherit' },
      }}
      slotProps={{
        message: { sx: { overflowWrap: 'anywhere', minWidth: 0 } },
        action: { sx: { pt: 0, flexShrink: 0 } },
      }}
      action={
        onRetry && (
          <Button
            color="inherit"
            size="small"
            sx={{ whiteSpace: 'nowrap' }}
            onClick={onRetry}
            disabled={disabled}
          >
            Retry
          </Button>
        )
      }
    >
      {children}
    </Alert>
  );
}
