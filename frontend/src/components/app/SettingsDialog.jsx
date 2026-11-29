import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Select,
  Typography,
} from '@mui/material';
import Close from '@mui/icons-material/Close';
import Check from '@mui/icons-material/Check';
import { fetchSettings, saveAutoHideTiming } from '../../services/boards/notoliApiClient';

const timings = { off: 'Off', immediate: 'Immediately', '5m': '5 min', '24h': '24 hr' };

export default function SettingsDialog({ open, onClose, onAfterClose }) {
  const [timing, setTiming] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const pendingSaveRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    async function load() {
      setLoading(true);
      setTiming('');
      setError('');
      try {
        // Reopening during a save must read the value after that write settles.
        if (pendingSaveRef.current) await pendingSaveRef.current.catch(() => {});
        if (!active) return;
        const settings = await fetchSettings();
        if (active) setTiming(settings.auto_hide_timing);
      } catch {
        if (active) setError('Couldn’t load settings.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [open, loadAttempt]);

  async function changeTiming(event) {
    const next = event.target.value;
    const previous = timing;
    setError('');
    setTiming(next);
    setSaving(true);
    const request = saveAutoHideTiming(next);
    pendingSaveRef.current = request;
    try {
      const settings = await request;
      setTiming(settings.auto_hide_timing);
    } catch {
      setTiming(previous);
      setError('Couldn’t save. Choose a time to retry.');
    } finally {
      pendingSaveRef.current = null;
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      onTransitionExited={async () => {
        // Apply visibility changes once the list is back in view and its preference is saved.
        if (pendingSaveRef.current) await pendingSaveRef.current.catch(() => {});
        onAfterClose?.();
      }}
      fullWidth
      maxWidth="xs"
      aria-labelledby="settings-title"
      slotProps={{
        paper: {
          sx: {
            m: 2,
            width: 'calc(100% - 32px)',
            border: '2.5px solid var(--page-background)',
            borderRadius: 2,
            color: 'var(--surface-text)',
          },
        },
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2.5,
          py: 1.5,
        }}
      >
        <DialogTitle id="settings-title" sx={{ p: 0, fontSize: 24, fontWeight: 'bold' }}>
          Settings
        </DialogTitle>
        <IconButton aria-label="Close settings" onClick={onClose} color="inherit">
          <Close />
        </IconButton>
      </Box>
      <Divider sx={{ mx: 2.5, borderBottomWidth: 2, borderColor: 'var(--surface-text)' }} />
      <DialogContent sx={{ px: 2.5, pt: 2, pb: 1 }}>
        <Typography
          component="h3"
          sx={{
            fontSize: 12,
            fontWeight: 700,
            lineHeight: '16px',
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
          }}
        >
          Tasks
        </Typography>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
            py: 1.25,
          }}
        >
          <Box component="span">
            <Typography
              component="span"
              id="auto-hide-label"
              sx={{ display: 'block', fontWeight: 'bold' }}
            >
              Auto-hide
            </Typography>
            <Typography component="span" id="auto-hide-description" variant="body2">
              After completion
            </Typography>
          </Box>
          <Select
            size="small"
            labelId="auto-hide-label"
            aria-describedby="auto-hide-description"
            value={timing}
            disabled={loading || saving || !timing}
            displayEmpty
            onChange={changeTiming}
            renderValue={(value) => timings[value] ?? (loading ? 'Loading…' : 'Unavailable')}
            sx={{
              minWidth: 112,
              minHeight: 42,
              fontSize: 14,
              color: 'inherit',
              bgcolor: 'rgba(255,255,255,0.23)',
            }}
            MenuProps={{
              slotProps: {
                paper: {
                  sx: { mt: 0.375, bgcolor: '#fff9dc', border: '1px solid #9b916c' },
                },
                list: { sx: { p: 0.5 } },
              },
            }}
          >
            {Object.entries(timings).map(([value, label]) => (
              <MenuItem
                key={value}
                value={value}
                sx={{
                  minHeight: 36,
                  px: 1.25,
                  gap: 1,
                  justifyContent: 'space-between',
                  fontSize: 14,
                  borderRadius: 1,
                }}
              >
                {label}
                {value === timing && <Check sx={{ fontSize: 16 }} />}
              </MenuItem>
            ))}
          </Select>
        </Box>
        {error && (
          <Box role="alert" sx={{ pb: 1 }}>
            <Typography component="span" variant="body2" color="error">
              {error}
            </Typography>
            {!timing && (
              <Button size="small" onClick={() => setLoadAttempt((count) => count + 1)}>
                Retry
              </Button>
            )}
          </Box>
        )}
      </DialogContent>
    </Dialog>
  );
}
