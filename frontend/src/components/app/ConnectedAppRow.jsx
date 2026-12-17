import LinkOffOutlined from '@mui/icons-material/LinkOffOutlined';
import { Box, Button, Typography } from '@mui/material';

export default function ConnectedAppRow({ name, clientId, disabled, onRevoke }) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) auto' },
        alignItems: 'center',
        gap: 1,
        overflowWrap: 'anywhere',
      }}
    >
      <Typography component="h2" variant="h6" sx={{ fontWeight: 700 }}>
        {name}
      </Typography>
      <Box
        component="dl"
        sx={{
          gridColumn: '1 / -1',
          m: 0,
          py: 1,
          px: 1.5,
          borderRadius: '6px',
          bgcolor: 'var(--dialog-field-focus-fill)',
        }}
      >
        <Typography component="dt" variant="caption" color="primary" sx={{ fontWeight: 700 }}>
          Client ID
        </Typography>
        <Typography
          component="dd"
          variant="body2"
          sx={{
            m: 0,
            fontFamily: 'monospace',
            fontSize: '0.8125rem',
            textWrap: 'balance',
            userSelect: 'all',
          }}
        >
          {clientId}
        </Typography>
      </Box>
      <Button
        variant="outlined"
        color="error"
        startIcon={<LinkOffOutlined />}
        disabled={disabled}
        onClick={onRevoke}
        aria-label={`Revoke ${name}`}
        sx={{
          gridArea: { sm: '1 / 2' },
          minHeight: 44,
          color: 'error.dark',
          textTransform: 'none',
        }}
      >
        Revoke
      </Button>
    </Box>
  );
}
