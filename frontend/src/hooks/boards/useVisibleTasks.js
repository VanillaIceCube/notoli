import { useEffect, useState } from 'react';

import { isClosed } from '../../utils/taskStatus';

const delays = { immediate: 0, '5m': 5 * 60_000, '24h': 24 * 60 * 60_000 };

export default function useVisibleTasks(tasks, timing, editingId) {
  const [now, setNow] = useState(Date.now);
  let nextExpiry = Infinity;
  const visible = tasks.filter((task) => {
    if (task.id === editingId || !isClosed(task.status) || !Object.hasOwn(delays, timing))
      return true;
    if (timing === 'immediate') return false;
    const expires = Date.parse(task.completed_at) + delays[timing];
    if (!Number.isFinite(expires)) return true;
    if (expires <= now) return false;
    nextExpiry = Math.min(nextExpiry, expires);
    return true;
  });

  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, nextExpiry - Date.now()));
    return () => clearTimeout(timer);
  }, [nextExpiry]);
  return visible;
}
