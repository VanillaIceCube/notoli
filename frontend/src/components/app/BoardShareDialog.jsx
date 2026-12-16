import { useSnackbarState } from '../app-core/AppSnackbar';
import RequestStatus from '../app-core/RequestStatus';
import useSession, { useSessionGuard } from '../../hooks/authentication/useSession';
import { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import Close from '@mui/icons-material/Close';
import PersonRemoveOutlined from '@mui/icons-material/PersonRemoveOutlined';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import PersonAdd from '@mui/icons-material/PersonAdd';
import styles from './BoardShareDialog.module.css';
import {
  addBoardCollaborator,
  removeBoardCollaborator,
} from '../../services/boards/notoliApiClient';

const userLabel = (user) =>
  user?.display_name || user?.username || user?.email || `User ${user?.id}`;
const userEmail = (user) => user?.email || '';

function AccessRow({ user, role, canRemove, disabled, removalError, onRemove }) {
  const label = userLabel(user);

  return (
    <Box className={styles.accessRow}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
          {label}
        </Typography>
        <Typography variant="caption" sx={{ display: 'block' }}>
          {userEmail(user) || 'No email on file'}
        </Typography>
      </Box>
      <Typography className={styles.role} variant="caption" color="text.secondary">
        {role}
      </Typography>
      {canRemove ? (
        <IconButton
          size="small"
          aria-label={removalError ? `Retry removing ${label}` : `Remove ${label}`}
          className={removalError ? styles.retry : undefined}
          onClick={onRemove}
          disabled={disabled}
          color="inherit"
        >
          {removalError ? (
            <ReplayRounded fontSize="small" />
          ) : (
            <PersonRemoveOutlined fontSize="small" />
          )}
        </IconButton>
      ) : null}
      {canRemove && removalError && (
        <div role="alert" className={styles.removalError}>
          {removalError}
        </div>
      )}
    </Box>
  );
}

export default function BoardShareDialog({ open, board, onClose, onExited, onBoardUpdated }) {
  const [error, setError] = useState(null);
  const [identifier, setIdentifier] = useState('');
  const [savingAdd, setSavingAdd] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removalErrors, setRemovalErrors] = useState({});
  const busy = savingAdd || removing;

  const owner = board?.owner_details;
  const collaborators = useMemo(() => board?.collaborators_details || [], [board]);
  const { username: currentUsername, email: currentEmail } = useSession();
  const isCurrentSession = useSessionGuard();
  const { showSnackbar, hideSnackbar, snackbar } = useSnackbarState();
  const isOwner = Boolean(
    owner &&
    ((currentUsername && owner.username === currentUsername) ||
      (currentEmail && owner.email === currentEmail)),
  );
  const people = [
    ...(owner ? [{ user: owner, role: 'Owner' }] : []),
    ...collaborators.map((collaborator) => ({ user: collaborator, role: 'Collaborator' })),
  ];

  const showError = (message, retryInvite = false) => {
    if (isCurrentSession()) setError({ message, retryInvite });
  };

  const handleAdd = async () => {
    const trimmed = identifier.trim();
    if (busy || !isCurrentSession() || !trimmed || !board || !isOwner) return;

    if (error?.duplicate) return;
    hideSnackbar();
    const matchesIdentifier = (user) =>
      user.username?.toLowerCase() === trimmed.toLowerCase() ||
      user.email?.toLowerCase() === trimmed.toLowerCase();
    const duplicate = collaborators.find(matchesIdentifier);
    if (duplicate) {
      setError({ message: `${userLabel(duplicate)} already has access.`, duplicate: true });
      return;
    }
    if (matchesIdentifier(owner)) {
      showError('The board owner already has access.');
      return;
    }

    setError(null);
    setSavingAdd(true);
    try {
      const updated = await addBoardCollaborator(board.id, { identifier: trimmed });
      if (!isCurrentSession()) return;
      onBoardUpdated(updated);
      setIdentifier('');
      const added = updated.collaborators_details.find(matchesIdentifier);
      showSnackbar('success', `${added ? userLabel(added) : trimmed} now has access.`);
    } catch (err) {
      showError(err.message || 'Unable to add collaborator.', true);
    } finally {
      setSavingAdd(false);
    }
  };

  const handleRemove = async (collaborator) => {
    if (
      !isCurrentSession() ||
      !board ||
      !collaborator?.id ||
      collaborator.id === owner?.id ||
      !isOwner
    )
      return;

    if (busy) return;
    setError(null);
    hideSnackbar();
    setRemoving(true);
    try {
      const updated = await removeBoardCollaborator(board.id, collaborator.id);
      if (!isCurrentSession()) return;
      setRemovalErrors((previous) => ({ ...previous, [collaborator.id]: null }));
      onBoardUpdated(updated);
      showSnackbar('success', `${userLabel(collaborator)}’s access was removed.`);
    } catch (err) {
      if (!isCurrentSession()) return;
      const message =
        err.status >= 400 && err.status < 500 && err.message
          ? err.message
          : `Couldn’t remove ${userLabel(collaborator)}.`;
      setRemovalErrors((previous) => ({ ...previous, [collaborator.id]: message }));
    } finally {
      setRemoving(false);
    }
  };

  if (!board) return null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth={false}
      slotProps={{
        transition: { onExited },
        paper: { className: 'notebook-dialog' },
      }}
    >
      {snackbar}
      <DialogTitle className={styles.header}>
        <Box component="span">
          <Typography component="span" className={styles.eyebrow}>
            Share board
          </Typography>
          {board.name}
        </Box>
        <IconButton aria-label="Close sharing dialog" onClick={onClose} color="inherit">
          <Close fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent className={styles.content}>
        <Stack spacing={2}>
          <Box sx={{ borderBottom: 1, borderColor: 'divider', pb: 1 }}>
            <Typography variant="subtitle2">People with access</Typography>
            <Box className={isOwner ? styles.ownerList : undefined}>
              {people.map(({ user, role }) => (
                <AccessRow
                  key={user.id}
                  user={user}
                  role={role}
                  disabled={busy}
                  removalError={removalErrors[user.id]}
                  canRemove={role === 'Collaborator' && isOwner}
                  onRemove={() => handleRemove(user)}
                />
              ))}
              {!people.length && <Typography sx={{ py: 1 }}>No people have access yet.</Typography>}
            </Box>
          </Box>
          {isOwner ? (
            <Box>
              <Typography variant="subtitle2">Invite a collaborator</Typography>
              <Box className={styles.invite}>
                <TextField
                  fullWidth
                  size="small"
                  error={Boolean(error?.duplicate)}
                  placeholder="Username or email"
                  value={identifier}
                  onChange={(event) => {
                    setIdentifier(event.target.value);
                    setError(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') handleAdd();
                  }}
                  disabled={busy}
                  variant="standard"
                  slotProps={{
                    htmlInput: {
                      'aria-label': 'Username or email address',
                    },
                  }}
                />
                <Button
                  variant="contained"
                  startIcon={<PersonAdd />}
                  onClick={handleAdd}
                  disabled={!identifier.trim() || busy || error?.duplicate}
                  sx={{ minHeight: 44 }}
                >
                  {savingAdd ? 'Adding…' : error?.retryInvite ? 'Retry' : 'Add'}
                </Button>
              </Box>
              {error?.duplicate && (
                <div role="alert" className={styles.duplicate}>
                  <ErrorOutlineRounded fontSize="small" />
                  {error.message}
                </div>
              )}
            </Box>
          ) : (
            <Typography variant="body2">Sharing is read-only for collaborators.</Typography>
          )}
          {error && !error.duplicate && <RequestStatus error>{error.message}</RequestStatus>}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
