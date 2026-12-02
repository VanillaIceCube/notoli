import { useEffect, useRef, useState } from 'react';
import { Button, MenuItem, Select, Typography } from '@mui/material';
import Check from '@mui/icons-material/Check';
import ChevronRight from '@mui/icons-material/ChevronRight';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import WebOutlined from '@mui/icons-material/WebOutlined';
import { useSessionGuard } from '../../hooks/authentication/useSession';
import { fetchSettings, saveSettings } from '../../services/boards/notoliApiClient';
import SettingsDialog from '../app-core/SettingsDialog';
import styles from './AppSettings.module.css';
import VisibilitySettings from './VisibilitySettings';

const timings = { off: 'Off', immediate: 'Immediately', '5m': '5 min', '24h': '24 hr' };

export default function AppSettings({
  open,
  visibilityOpen,
  onClose,
  onAfterClose,
  onOpenVisibility,
  onVisibilityChange,
}) {
  const isCurrentSession = useSessionGuard();
  const [savedSettings, setSavedSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pendingChanges, setPendingChanges] = useState([]);
  const [error, setError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const pendingCloseRef = useRef(null);
  const nextChange = pendingChanges[0];
  const settings = Object.assign({}, savedSettings, ...pendingChanges);
  const timing = settings.auto_hide_timing ?? '';
  const controlsDisabled = loading || !savedSettings;

  const viewsHeadingRef = useRef(null);
  const visibilityButtonRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    async function load() {
      setLoading(true);
      setSavedSettings(null);
      setError('');
      try {
        const saved = await fetchSettings();
        if (active) setSavedSettings(saved);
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

  function changeSettings(changes) {
    setPendingChanges((pending) => [...pending, changes]);
    setError('');
  }

  function retryLoad() {
    viewsHeadingRef.current.focus();
    setLoadAttempt((count) => count + 1);
  }

  // Each PATCH returns the whole record. Apply edits in order while showing every pending choice.
  useEffect(() => {
    if (!isCurrentSession()) return;
    if (!nextChange) {
      pendingCloseRef.current?.();
      pendingCloseRef.current = null;
      return;
    }
    saveSettings(nextChange)
      .then(setSavedSettings, () => {
        setError('Couldn’t save. Try again.');
        pendingCloseRef.current = null;
      })
      .finally(() => setPendingChanges((pending) => pending.slice(1)));
  }, [nextChange, isCurrentSession]);

  function closeSettings() {
    if (nextChange) pendingCloseRef.current = onClose;
    else onClose?.();
  }

  return (
    <SettingsDialog
      open={open}
      title={visibilityOpen ? 'Board/List Visibility' : 'Settings'}
      onClose={closeSettings}
      onBack={visibilityOpen ? closeSettings : undefined}
      returnFocusRef={visibilityButtonRef}
      onTransitionExited={() => onAfterClose?.(savedSettings)}
    >
      {!visibilityOpen && (
        <div className="settings-content">
          <section aria-labelledby="settings-views">
            <h3
              id="settings-views"
              className={styles.groupTitle}
              ref={viewsHeadingRef}
              tabIndex={-1}
            >
              <WebOutlined />
              Views
            </h3>
            <div className="settings-panel">
              <label className="settings-row">
                Descriptive Tasks
                <input
                  type="checkbox"
                  role="switch"
                  checked={settings.descriptive_task_modal ?? false}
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
            <div className="settings-panel">
              <div className={`settings-row ${styles.timingRow}`}>
                <span id="auto-hide-label">Auto-hide completed tasks</span>
                <Select
                  className={styles.timing}
                  size="small"
                  labelId="auto-hide-label"
                  IconComponent={ExpandMoreRounded}
                  value={timing}
                  disabled={controlsDisabled}
                  displayEmpty
                  onChange={(event) => changeSettings({ auto_hide_timing: event.target.value })}
                  renderValue={(value) => timings[value] ?? (loading ? 'Loading…' : 'Unavailable')}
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
                className="settings-row"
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
              {!savedSettings && (
                <Button size="small" onClick={retryLoad}>
                  Retry
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      <VisibilitySettings active={visibilityOpen} onChange={onVisibilityChange} />
    </SettingsDialog>
  );
}
