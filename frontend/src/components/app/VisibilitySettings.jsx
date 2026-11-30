import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  DialogContent,
  Divider,
  FormControlLabel,
  Stack,
  Switch,
  Typography,
} from '@mui/material';
import { fetchVisibility, saveVisibility } from '../../services/boards/notoliApiClient';
import { useSessionGuard } from '../../hooks/authentication/useSession';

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
      <FormControlLabel
        key={item.id}
        labelPlacement="start"
        sx={{
          m: 0,
          pl: isBoard ? 1.25 : 3.75,
          pr: 0.5,
          minHeight: 44,
          justifyContent: 'space-between',
          ...(isBoard && {
            bgcolor: 'color-mix(in srgb, var(--surface-text) 8%, transparent)',
            borderRadius: 2,
          }),
        }}
        label={
          <Typography sx={{ fontWeight: isBoard ? 'bold' : 'normal', overflowWrap: 'anywhere' }}>
            {item.name}
          </Typography>
        }
        control={
          <Switch
            checked={boardVisible && (pending[key] ?? item.visible)}
            disabled={!boardVisible}
            sx={{
              '& .MuiSwitch-switchBase:not(.Mui-checked)': {
                color: 'var(--surface-background)',
                '& .MuiSwitch-thumb': { border: '1px solid var(--surface-text)' },
              },
            }}
            slotProps={{
              input: {
                role: 'switch',
                'aria-label': 'Show ' + kind + ' ' + item.name,
                'aria-busy': key in pending,
              },
            }}
            onChange={(event) => change(kind, item.id, event.target.checked)}
          />
        }
      />
    );
  }

  if (!active) return null;

  const listsByBoard = new Map();
  for (const list of inventory?.lists ?? []) {
    if (!listsByBoard.has(list.board_id)) listsByBoard.set(list.board_id, []);
    listsByBoard.get(list.board_id).push(list);
  }
  return (
    <DialogContent sx={{ px: 1.25, pt: 1.5, pb: 1.5 }}>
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
      <Stack spacing={1}>
        {inventory?.boards.map((board) => (
          <Stack key={board.id}>
            {row('board', board)}
            <Stack
              divider={
                <Divider
                  aria-hidden="true"
                  sx={{
                    ml: 3.75,
                    mr: 2,
                    borderColor: 'color-mix(in srgb, var(--surface-text) 16%, transparent)',
                  }}
                />
              }
            >
              {listsByBoard
                .get(board.id)
                ?.map((list) => row('list', list, pending[`board-${board.id}`] ?? board.visible))}
            </Stack>
          </Stack>
        ))}
      </Stack>
    </DialogContent>
  );
}
