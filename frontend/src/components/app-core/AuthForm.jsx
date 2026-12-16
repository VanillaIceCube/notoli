import { Box, Button, Link, Paper, Stack, TextField, Typography } from '@mui/material';
import { visuallyHidden } from '@mui/utils';
import { Link as RouterLink } from 'react-router';

export function AuthField(props) {
  return (
    <TextField
      fullWidth
      variant="standard"
      slotProps={{ inputLabel: { shrink: true } }}
      sx={{
        '& .MuiInputLabel-root': { fontSize: '1.125rem', fontWeight: 600 },
        '& .MuiInput-root': { minHeight: 42 },
        '& .MuiInput-root::before': { borderBottomColor: 'var(--dialog-field-outline)' },
      }}
      {...props}
    />
  );
}

export function AuthLink({ to, children }) {
  return (
    <Link component={RouterLink} to={to} underline="always" sx={{ color: 'inherit' }}>
      {children}
    </Link>
  );
}

export default function AuthForm({ title, onSubmit, isSubmitting, submitLabel, footer, children }) {
  return (
    <Stack
      component="main"
      sx={{
        px: 2,
        py: 3,
        minHeight: '100dvh',
        boxSizing: 'border-box',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Paper
        variant="notebook"
        sx={{
          width: '100%',
          maxWidth: 420,
          boxSizing: 'border-box',
          py: { xs: 2, sm: 3 },
          pr: { xs: 2, sm: 3 },
          pl: 'calc(var(--margin-x) + clamp(14px, 4vw, 22px))',
        }}
      >
        <Stack
          direction="row"
          spacing={1}
          sx={{
            alignItems: 'center',
            justifyContent: 'center',
            pr: 'var(--margin-x)',
            pt: 0.5,
            pb: 3,
            mb: 2.5,
            borderBottom: 1,
            borderColor: 'divider',
          }}
        >
          <img src="/notoli-mark.svg" width="32" height="32" alt="" style={{ marginTop: 2 }} />
          <Typography
            component="div"
            sx={{ fontSize: '1.875rem', lineHeight: 1, fontWeight: 700, letterSpacing: '-0.05em' }}
          >
            notoli
          </Typography>
        </Stack>
        <Typography component="h1" sx={visuallyHidden}>
          {title}
        </Typography>
        <Box
          component="form"
          aria-label={title}
          autoComplete="on"
          sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <Stack
            spacing={2}
            sx={{
              bgcolor: 'var(--notebook-inset)',
              border: '1px solid var(--dialog-rule)',
              borderRadius: '10px',
              p: 2,
            }}
          >
            {children}
          </Stack>
          <Button
            fullWidth
            type="submit"
            disabled={isSubmitting}
            variant="contained"
            sx={{ minHeight: 44 }}
          >
            {submitLabel}
          </Button>
          <Typography variant="body2" sx={{ textAlign: 'center', overflowWrap: 'anywhere' }}>
            {footer}
          </Typography>
        </Box>
      </Paper>
    </Stack>
  );
}
