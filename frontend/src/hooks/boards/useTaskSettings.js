import { useEffect, useState } from 'react';
import { fetchSettings } from '../../services/boards/notoliApiClient';

export default function useTaskSettings(settingsUpdate) {
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    let latest = 0;
    // A new route must check the account, even if an earlier settings dialog saved a value.
    if (settingsUpdate?.preferences) {
      setSettings((current) => current && settingsUpdate.preferences);
    }
    async function refreshSettings() {
      const request = ++latest;
      try {
        const saved = await fetchSettings();
        if (request === latest) setSettings(saved);
      } catch {
        // Without a saved preference, keep the checklist available and notes hidden.
        if (request === latest) setSettings((current) => current ?? {});
      }
    }
    refreshSettings();
    window.addEventListener('focus', refreshSettings);
    return () => {
      latest++;
      window.removeEventListener('focus', refreshSettings);
    };
  }, [settingsUpdate]);

  return settings;
}
