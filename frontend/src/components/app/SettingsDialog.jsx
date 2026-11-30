import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  SvgIcon,
  Typography,
} from '@mui/material';
import Close from '@mui/icons-material/Close';
import Check from '@mui/icons-material/Check';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { fetchSettings, saveAutoHideTiming } from '../../services/boards/notoliApiClient';

import VisibilitySettings from './VisibilitySettings';

const timings = { off: 'Off', immediate: 'Immediately', '5m': '5 min', '24h': '24 hr' };

const categoryHeadingSx = {
  fontSize: 12,
  fontWeight: 700,
  lineHeight: '16px',
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
};

// Measure the natural content separately from the clipping element whose height animates.
function observeSettingsContent(content) {
  if (!content || typeof ResizeObserver === 'undefined') return;
  const frame = content.parentElement;
  const updateHeight = () => {
    frame.style.height = `${content.getBoundingClientRect().height}px`;
  };
  updateHeight();
  const observer = new ResizeObserver(updateHeight);
  observer.observe(content);
  return () => observer.disconnect();
}

export default function SettingsDialog({
  open,
  visibilityOpen,
  onClose,
  onAfterClose,
  onOpenVisibility,
  onVisibilityChange,
}) {
  const [timing, setTiming] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const pendingSaveRef = useRef(null);

  const headerButtonRef = useRef(null);
  const visibilityButtonRef = useRef(null);
  const scrollRef = useRef(null);
  const previousViewRef = useRef(visibilityOpen);

  useLayoutEffect(() => {
    if (open && previousViewRef.current !== visibilityOpen) {
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      (visibilityOpen ? headerButtonRef : visibilityButtonRef).current?.focus({
        preventScroll: true,
      });
    }
    previousViewRef.current = visibilityOpen;
  }, [open, visibilityOpen]);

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
            border: '3px solid var(--surface-text)',
            borderRadius: 3,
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
          {visibilityOpen ? 'Board/List Visibility' : 'Settings'}
        </DialogTitle>
        <IconButton
          ref={headerButtonRef}
          aria-label={visibilityOpen ? 'Back to Settings' : 'Close settings'}
          onClick={onClose}
          color="inherit"
        >
          {visibilityOpen ? (
            <SvgIcon>
              <path
                d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </SvgIcon>
          ) : (
            <Close />
          )}
        </IconButton>
      </Box>
      <Divider sx={{ mx: 2.5 }} />
      <Box ref={scrollRef} sx={{ minHeight: 0, overflowY: 'auto' }}>
        <Box
          sx={{
            overflow: 'clip',
            '@media (prefers-reduced-motion: no-preference)': {
              transition: 'height 260ms cubic-bezier(0.2, 0, 0.2, 1)',
              '& .MuiDialogContent-root': {
                animation: 'settings-content-enter 180ms ease-out both',
              },
              '@keyframes settings-content-enter': {
                from: { opacity: 0.35 },
                to: { opacity: 1 },
              },
            },
          }}
        >
          <div ref={observeSettingsContent}>
            {!visibilityOpen && (
              <DialogContent sx={{ px: 2.5, pt: 2, pb: 1 }}>
                <Typography component="h3" sx={categoryHeadingSx}>
                  Visibility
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
                  <Typography component="span" id="auto-hide-label" sx={{ fontWeight: 'bold' }}>
                    Auto-hide completed tasks
                  </Typography>
                  <Select
                    size="small"
                    labelId="auto-hide-label"
                    value={timing}
                    disabled={loading || saving || !timing}
                    displayEmpty
                    onChange={changeTiming}
                    renderValue={(value) =>
                      timings[value] ?? (loading ? 'Loading…' : 'Unavailable')
                    }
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
                <Divider
                  aria-hidden="true"
                  sx={{ borderColor: 'color-mix(in srgb, var(--surface-text) 16%, transparent)' }}
                />
                <Button
                  ref={visibilityButtonRef}
                  onClick={onOpenVisibility}
                  sx={{
                    typography: 'body1',
                    fontWeight: 'bold',
                    textTransform: 'none',
                    color: 'inherit',
                    width: '100%',
                    justifyContent: 'space-between',
                    my: 1,
                    px: 0,
                  }}
                  endIcon={<ChevronRight />}
                >
                  Board/List Visibility
                </Button>
              </DialogContent>
            )}
            <VisibilitySettings active={visibilityOpen} onChange={onVisibilityChange} />
          </div>
        </Box>
      </Box>
    </Dialog>
  );
}
