import { useEffect, useRef, useState } from 'react';
import { Button, MenuItem, Select } from '@mui/material';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import UnfoldLessRounded from '@mui/icons-material/UnfoldLessRounded';
import LayersOutlined from '@mui/icons-material/LayersOutlined';
import Check from '@mui/icons-material/Check';
import ChevronRight from '@mui/icons-material/ChevronRight';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import ChecklistRounded from '@mui/icons-material/ChecklistRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import RequestStatus from '../app-core/RequestStatus';
import { useSessionGuard } from '../../hooks/authentication/useSession';
import { fetchSettings, saveSettings } from '../../services/boards/notoliApiClient';
import SettingsDialog from '../app-core/SettingsDialog';
import styles from './AppSettings.module.css';
import VisibilitySettings from './VisibilitySettings';

const timings = { off: 'Off', immediate: 'Immediately', '5m': '5 min', '24h': '24 hr' };

const activityFilters = { comments: 'Comments', all: 'All activity' };

function SettingSelect({
  icon: Icon,
  labelId,
  label,
  options,
  selected,
  disabled,
  loading,
  onChange,
}) {
  return (
    <div className={`settings-row ${styles.selectRow}`}>
      <Icon fontSize="small" />
      <span id={labelId}>{label}</span>
      <Select
        className={styles.select}
        size="small"
        labelId={labelId}
        IconComponent={ExpandMoreRounded}
        value={selected}
        disabled={disabled}
        displayEmpty
        onChange={(event) => onChange(event.target.value)}
        renderValue={(value) => options[value] ?? (loading ? 'Loading…' : 'Unavailable')}
        MenuProps={{
          slotProps: {
            paper: { className: styles.selectMenu },
            list: { sx: { p: 0.5 } },
          },
        }}
      >
        {Object.entries(options).map(([value, label]) => (
          <MenuItem key={value} value={value}>
            {label}
            {value === selected && <Check fontSize="inherit" />}
          </MenuItem>
        ))}
      </Select>
    </div>
  );
}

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
  const controlsDisabled = loading || !savedSettings;

  const preferencesRef = useRef(null);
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
    preferencesRef.current.focus();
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
          {error && (
            <RequestStatus error onRetry={savedSettings ? undefined : retryLoad}>
              {error}
            </RequestStatus>
          )}
          <div
            className="settings-panel"
            role="group"
            aria-label="Task preferences"
            ref={preferencesRef}
            tabIndex={-1}
          >
            <label className="settings-row">
              <ChecklistRounded fontSize="small" />
              <span className={styles.label}>Descriptive Tasks</span>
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
            <SettingSelect
              icon={ScheduleRounded}
              labelId="auto-hide-label"
              label="Auto-hide completed tasks"
              options={timings}
              selected={settings.auto_hide_timing ?? ''}
              loading={loading}
              disabled={controlsDisabled}
              onChange={(value) => changeSettings({ auto_hide_timing: value })}
            />
          </div>
          <div className="settings-panel" role="group" aria-labelledby="activity-title">
            <h3 className={styles.sectionTitle} id="activity-title">
              Task activity
            </h3>
            <SettingSelect
              icon={HistoryOutlined}
              labelId="activity-filter-label"
              label="Open tasks on"
              options={activityFilters}
              selected={settings.activity_default_filter ?? ''}
              loading={loading}
              disabled={controlsDisabled}
              onChange={(value) => changeSettings({ activity_default_filter: value })}
            />
            <label className="settings-row">
              <UnfoldLessRounded fontSize="small" />
              <span className={styles.label}>Compact actions</span>
              <input
                type="checkbox"
                role="switch"
                checked={settings.compact_actions ?? false}
                disabled={controlsDisabled}
                onChange={(event) => changeSettings({ compact_actions: event.target.checked })}
              />
            </label>
            <label className="settings-row">
              <LayersOutlined fontSize="small" />
              <span className={styles.label}>Group field changes</span>
              <input
                type="checkbox"
                role="switch"
                checked={settings.group_field_changes ?? false}
                disabled={controlsDisabled || !settings.compact_actions}
                onChange={(event) => changeSettings({ group_field_changes: event.target.checked })}
              />
            </label>
          </div>
          <div className="settings-panel">
            <Button
              startIcon={<VisibilityOutlined />}
              ref={visibilityButtonRef}
              onClick={onOpenVisibility}
              className="settings-row"
              endIcon={<ChevronRight />}
            >
              <span className={styles.label}>Board/List Visibility</span>
            </Button>
          </div>
        </div>
      )}
      <VisibilitySettings active={visibilityOpen} onChange={onVisibilityChange} />
    </SettingsDialog>
  );
}
