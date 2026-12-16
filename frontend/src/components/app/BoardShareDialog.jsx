import RequestStatus from '../app-core/RequestStatus';
import useSession, { useSessionGuard } from '../../hooks/authentication/useSession';
import { useMemo, useState } from 'react';
import {
  Avatar,
  Box,
  Button,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import Close from '@mui/icons-material/Close';
import Delete from '@mui/icons-material/Delete';
import PersonAdd from '@mui/icons-material/PersonAdd';
import styles from './BoardShareDialog.module.css';
import {
  addBoardCollaborator,
  removeBoardCollaborator,
} from '../../services/boards/notoliApiClient';

const userLabel = (user) =>
  user?.display_name || user?.username || user?.email || `User ${user?.id}`;
const userEmail = (user) => user?.email || '';
const userInitials = (user) => {
  const base = userLabel(user).trim();
  return (base || '?').slice(0, 2).toUpperCase();
};

function AccessRow({ user, role, canRemove, removing, saving, onRemove }) {
  const label = userLabel(user);

  return (
    <Box className={styles.accessRow}>
      <Avatar className={styles.avatar}>{userInitials(user)}</Avatar>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" noWrap sx={{ fontWeight: 'bold' }}>
          {label}
        </Typography>
        <Typography variant="caption" noWrap sx={{ display: 'block' }}>
          {userEmail(user) || 'No email on file'}
        </Typography>
      </Box>
      <Chip
        label={role}
        size="small"
        variant={role === 'Owner' ? 'filled' : 'outlined'}
        className={styles.role}
      />
      {canRemove ? (
        <IconButton
          size="small"
          aria-label={`Remove ${label}`}
          onClick={onRemove}
          disabled={removing || saving}
          color="inherit"
        >
          <Delete fontSize="small" />
        </IconButton>
      ) : (
        <Box sx={{ width: 34 }} />
      )}
    </Box>
  );
}

export default function BoardShareDialog({ open, board, onClose, onExited, onBoardUpdated }) {
  const [error, setError] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [savingAdd, setSavingAdd] = useState(false);
  const [removingUserId, setRemovingUserId] = useState(null);

  const owner = board?.owner_details;
  const collaborators = useMemo(() => board?.collaborators_details || [], [board]);
  const { username: currentUsername, email: currentEmail } = useSession();
  const isCurrentSession = useSessionGuard();
  const isOwner = Boolean(
    owner &&
    ((currentUsername && owner.username === currentUsername) ||
      (currentEmail && owner.email === currentEmail)),
  );
  const people = [
    ...(owner ? [{ user: owner, role: 'Owner' }] : []),
    ...collaborators.map((collaborator) => ({ user: collaborator, role: 'Collaborator' })),
  ];

  const showError = (message) => {
    if (isCurrentSession()) setError(message);
  };

  const handleAdd = async () => {
    const trimmed = identifier.trim();
    if (savingAdd || removingUserId || !isCurrentSession() || !trimmed || !board || !isOwner)
      return;

    const duplicate = collaborators.some(
      (collaborator) =>
        collaborator.username?.toLowerCase() === trimmed.toLowerCase() ||
        collaborator.email?.toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      showError('That user is already a collaborator.');
      return;
    }
    if (
      owner?.username?.toLowerCase() === trimmed.toLowerCase() ||
      owner?.email?.toLowerCase() === trimmed.toLowerCase()
    ) {
      showError('The board owner already has access.');
      return;
    }

    setError('');
    setSavingAdd(true);
    try {
      const updated = await addBoardCollaborator(board.id, { identifier: trimmed });
      if (!isCurrentSession()) return;
      onBoardUpdated(updated);
      setIdentifier('');
    } catch (err) {
      showError(err.message || 'Unable to add collaborator.');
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

    if (savingAdd || removingUserId) return;
    setError('');
    setRemovingUserId(collaborator.id);
    try {
      const updated = await removeBoardCollaborator(board.id, collaborator.id);
      if (!isCurrentSession()) return;
      onBoardUpdated(updated);
    } catch (err) {
      showError(err.message || 'Unable to remove collaborator.');
    } finally {
      setRemovingUserId(null);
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
        paper: { className: styles.paper },
      }}
    >
      <DialogTitle className={styles.header}>
        <Typography
          component="span"
          variant="h6"
          noWrap
          sx={{
            fontWeight: 'bold',
          }}
        >
          Share "{board?.name}"
        </Typography>
        <IconButton aria-label="Close sharing dialog" onClick={onClose} size="small">
          <Close fontSize="small" />
        </IconButton>
      </DialogTitle>
      <Divider className={styles.divider} sx={{ mx: 3 }} />
      <DialogContent sx={{ px: 3, pt: 1.5, pb: 2.75 }}>
        <Stack spacing={2.25}>
          {isOwner ? (
            <Box>
              <Typography
                variant="subtitle2"
                sx={{
                  fontWeight: 'bold',
                  mb: 1,
                }}
              >
                Invite a collaborator
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField
                  fullWidth
                  size="small"
                  placeholder="Username or email address"
                  value={identifier}
                  onChange={(event) => {
                    setIdentifier(event.target.value);
                    setError('');
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') handleAdd();
                  }}
                  disabled={savingAdd || Boolean(removingUserId)}
                  className={styles.inviteField}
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
                  disabled={!identifier.trim() || savingAdd || Boolean(removingUserId)}
                  sx={{
                    minWidth: { xs: '100%', sm: 92 },
                    '&:hover': { bgcolor: 'background.default' },
                  }}
                >
                  {savingAdd ? 'Adding...' : 'Add'}
                </Button>
              </Stack>
            </Box>
          ) : (
            <Typography variant="body2">Sharing is read-only for collaborators.</Typography>
          )}

          {error && <RequestStatus error>{error}</RequestStatus>}
          <Box>
            <Typography
              variant="subtitle2"
              sx={{
                fontWeight: 'bold',
                mb: 1,
              }}
            >
              People with access
            </Typography>
            <Divider className={styles.divider} />
            {people.length ? (
              <Box sx={{ py: 0.25 }}>
                {people.map(({ user, role }) => (
                  <AccessRow
                    key={`${role}-${user?.id}`}
                    user={user}
                    role={role}
                    saving={savingAdd}
                    removing={removingUserId === user?.id}
                    canRemove={role === 'Collaborator' && isOwner}
                    onRemove={() => handleRemove(user)}
                  />
                ))}
              </Box>
            ) : (
              <Typography sx={{ py: 1.25 }}>No people have access yet.</Typography>
            )}
            <Divider className={styles.divider} />
          </Box>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
