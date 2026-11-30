import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Select,
  Typography,
} from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import Close from '@mui/icons-material/Close';
import Check from '@mui/icons-material/Check';
import ChevronRight from '@mui/icons-material/ChevronRight';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import WebOutlined from '@mui/icons-material/WebOutlined';
import { fetchSettings, saveSettings } from '../../services/boards/notoliApiClient';
import styles from './SettingsDialog.module.css';
import VisibilitySettings from './VisibilitySettings';

const timings = { off: 'Off', immediate: 'Immediately', '5m': '5 min', '24h': '24 hr' };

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
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const pendingSaveRef = useRef(null);
  const timing = settings?.auto_hide_timing ?? '';
  const controlsDisabled = loading || saving || !settings;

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
      setSettings(null);
      setError('');
      try {
        const saved = await fetchSettings();
        if (active) setSettings(saved);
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

  async function changeSettings(changes) {
    const previous = settings;
    setError('');
    setSettings({ ...previous, ...changes });
    setSaving(true);
    const request = saveSettings(changes);
    pendingSaveRef.current = request;
    try {
      setSettings(await request);
    } catch {
      setSettings(previous);
      setError('Couldn’t save. Try again.');
    } finally {
      pendingSaveRef.current = null;
      setSaving(false);
    }
  }

  async function closeSettings() {
    // The checklist needs the saved tap behavior as soon as the dialog closes.
    try {
      if (pendingSaveRef.current) await pendingSaveRef.current;
    } catch {
      return; // Keep the save error visible so the user can retry.
    }
    onClose?.();
  }

  return (
    <Dialog
      open={open}
      onClose={closeSettings}
      onTransitionExited={() => onAfterClose?.(settings)}
      maxWidth={false}
      aria-labelledby="settings-title"
      slotProps={{ paper: { className: styles.paper } }}
    >
      <header className={styles.header}>
        {visibilityOpen ? (
          <IconButton
            ref={headerButtonRef}
            className={styles.headerButton}
            aria-label="Back to Settings"
            onClick={closeSettings}
          >
            <ArrowBackRounded fontSize="small" />
          </IconButton>
        ) : (
          <span className={styles.titleIcon} aria-hidden="true">
            <TuneRounded fontSize="small" />
          </span>
        )}
        <DialogTitle id="settings-title" className={styles.title}>
          {visibilityOpen ? 'Board/List Visibility' : 'Settings'}
        </DialogTitle>
        {!visibilityOpen && (
          <IconButton
            className={styles.headerButton}
            aria-label="Close settings"
            onClick={closeSettings}
          >
            <Close fontSize="small" />
          </IconButton>
        )}
      </header>
      <div ref={scrollRef} className={styles.scroll}>
        <div className={styles.frame}>
          <div ref={observeSettingsContent}>
            {!visibilityOpen && (
              <DialogContent className={styles.content}>
                <section aria-labelledby="settings-views">
                  <h3 id="settings-views" className={styles.groupTitle}>
                    <WebOutlined />
                    Views
                  </h3>
                  <div className={styles.panel}>
                    <label className={styles.row}>
                      Descriptive Tasks
                      <input
                        className={styles.switchControl}
                        type="checkbox"
                        role="switch"
                        checked={settings?.descriptive_task_modal ?? false}
                        disabled={controlsDisabled}
                        onChange={(event) =>
                          changeSettings({ descriptive_task_modal: event.target.checked })
                        }
                      />
                    </label>
                  </div>
                </section>
                <section aria-labelledby="settings-visibility">
                  <h3 id="settings-visibility" className={styles.groupTitle}>
                    <VisibilityOutlined />
                    Visibility
                  </h3>
                  <div className={styles.panel}>
                    <div className={`${styles.row} ${styles.timingRow}`}>
                      <span id="auto-hide-label">Auto-hide completed tasks</span>
                      <Select
                        className={styles.timing}
                        size="small"
                        labelId="auto-hide-label"
                        IconComponent={ExpandMoreRounded}
                        value={timing}
                        disabled={controlsDisabled}
                        displayEmpty
                        onChange={(event) =>
                          changeSettings({ auto_hide_timing: event.target.value })
                        }
                        renderValue={(value) =>
                          timings[value] ?? (loading ? 'Loading…' : 'Unavailable')
                        }
                        MenuProps={{
                          slotProps: {
                            paper: { className: styles.timingMenu },
                            list: { sx: { p: 0.5 } },
                          },
                        }}
                      >
                        {Object.entries(timings).map(([value, label]) => (
                          <MenuItem key={value} value={value}>
                            {label}
                            {value === timing && <Check fontSize="inherit" />}
                          </MenuItem>
                        ))}
                      </Select>
                    </div>
                    <Button
                      ref={visibilityButtonRef}
                      onClick={onOpenVisibility}
                      className={styles.row}
                      endIcon={<ChevronRight />}
                    >
                      Board/List Visibility
                    </Button>
                  </div>
                </section>
                {error && (
                  <div role="alert">
                    <Typography component="span" variant="body2" color="error">
                      {error}
                    </Typography>
                    {!settings && (
                      <Button size="small" onClick={() => setLoadAttempt((count) => count + 1)}>
                        Retry
                      </Button>
                    )}
                  </div>
                )}
              </DialogContent>
            )}
            <VisibilitySettings active={visibilityOpen} onChange={onVisibilityChange} />
          </div>
        </div>
      </div>
    </Dialog>
  );
}
