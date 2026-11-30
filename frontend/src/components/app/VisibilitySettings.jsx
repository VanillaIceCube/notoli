import { useEffect, useRef, useState } from 'react';
import { Alert, Button, DialogContent, Typography } from '@mui/material';
import FormatListBulleted from '@mui/icons-material/FormatListBulleted';
import WebOutlined from '@mui/icons-material/WebOutlined';
import { fetchVisibility, saveVisibility } from '../../services/boards/notoliApiClient';
import { useSessionGuard } from '../../hooks/authentication/useSession';
import styles from './SettingsDialog.module.css';

export default function VisibilitySettings({ active, onChange }) {
  const isCurrentSession = useSessionGuard();
  const [inventory, setInventory] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState({});
  const hasOpenedRef = useRef(false);
  const saveRevisionRef = useRef(0);

  useEffect(() => {
    // Preload on mount, refresh on entry, and skip the trip back to Settings.
    if (!active && hasOpenedRef.current) return;
    if (active) hasOpenedRef.current = true;
    let cancelled = false;
    setError('');
    async function refresh() {
      try {
        let revision;
        let data;
        do {
          revision = saveRevisionRef.current;
          data = await fetchVisibility();
          if (cancelled || !isCurrentSession()) return;
          // A switch saved during this read may already be newer than its response.
        } while (revision !== saveRevisionRef.current);
        setInventory(data);
      } catch {
        if (cancelled || !isCurrentSession()) return;
        setInventory(null);
        setError('Couldn’t load boards and lists.');
      }
    }
    refresh();
    return () => {
      cancelled = true;
    };
  }, [active, attempt, isCurrentSession]);

  async function change(kind, id, visible) {
    const key = `${kind}-${id}`;
    if (key in pending) return;
    setPending((previous) => ({ ...previous, [key]: visible }));
    setError('');
    try {
      const updated = await saveVisibility(kind, id, visible);
      onChange(kind, updated);
      if (!isCurrentSession()) return;
      saveRevisionRef.current += 1;
      const group = kind === 'board' ? 'boards' : 'lists';
      setInventory(
        (previous) =>
          previous && {
            ...previous,
            [group]: previous[group].map((item) => (item.id === id ? updated : item)),
          },
      );
    } catch {
      if (isCurrentSession()) setError('Couldn’t save your change. Try the switch again.');
    } finally {
      if (isCurrentSession())
        setPending((previous) => {
          const next = { ...previous };
          delete next[key];
          return next;
        });
    }
  }

  function row(kind, item, boardVisible = true) {
    const isBoard = kind === 'board';
    const key = `${kind}-${item.id}`;
    return (
      <label key={key} className={isBoard ? styles.row : `${styles.row} ${styles.listRow}`}>
        <span className={styles.itemName}>
          {isBoard ? <WebOutlined /> : <FormatListBulleted />}
          {item.name}
        </span>
        <input
          className={styles.switchControl}
          type="checkbox"
          role="switch"
          aria-label={`Show ${kind} ${item.name}`}
          aria-busy={key in pending}
          checked={boardVisible && (pending[key] ?? item.visible)}
          disabled={!boardVisible}
          onChange={(event) => change(kind, item.id, event.target.checked)}
        />
      </label>
    );
  }

  if (!active) return null;

  const listsByBoard = new Map();
  for (const list of inventory?.lists ?? []) {
    if (!listsByBoard.has(list.board_id)) listsByBoard.set(list.board_id, []);
    listsByBoard.get(list.board_id).push(list);
  }
  return (
    <DialogContent className={styles.content}>
      {error && (
        <Alert
          severity="error"
          action={!inventory && <Button onClick={() => setAttempt((n) => n + 1)}>Retry</Button>}
        >
          {error}
        </Alert>
      )}
      {!inventory && !error && <Typography role="status">Loading…</Typography>}
      {inventory?.boards.length === 0 && <Typography>No boards yet.</Typography>}
      {inventory?.boards.map((board) => (
        <div key={board.id} className={styles.panel}>
          {row('board', board)}
          {listsByBoard
            .get(board.id)
            ?.map((list) => row('list', list, pending[`board-${board.id}`] ?? board.visible))}
        </div>
      ))}
    </DialogContent>
  );
}
