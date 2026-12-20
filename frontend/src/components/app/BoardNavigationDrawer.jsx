import { useSnackbarState } from '../app-core/AppSnackbar';
import RequestStatus from '../app-core/RequestStatus';
import NavigationDrawerFooter from '../app-core/NavigationDrawerFooter';
import GestureDrawer from '../app-core/GestureDrawer';
import useSession, { useSessionGuard } from '../../hooks/authentication/useSession';
import { getSessionSnapshot } from '../../services/authentication/sessionState';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  List,
  ListItemButton,
  ListItemText,
  Typography,
  Button,
  IconButton,
  Menu,
  MenuItem,
  useMediaQuery,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Delete from '@mui/icons-material/Delete';
import Edit from '@mui/icons-material/Edit';
import MoreVert from '@mui/icons-material/MoreVert';
import Share from '@mui/icons-material/Share';
import TuneOutlined from '@mui/icons-material/TuneOutlined';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import Divider from '@mui/material/Divider';
import { matchBoardPath } from '../../utils/navigation';
import { Link, useLocation, useNavigate } from 'react-router';
import Collapse from '@mui/material/Collapse';
import ExpandLess from '@mui/icons-material/ExpandLess';
import ExpandMore from '@mui/icons-material/ExpandMore';
import BoardShareDialog from './BoardShareDialog';
import InlineTextEditor from '../boards/InlineTextEditor';
import styles from './BoardNavigationDrawer.module.css';

import {
  createBoard,
  deleteBoard,
  updateBoard,
  saveVisibility,
} from '../../services/boards/notoliApiClient';

export default function BoardNavigationDrawer({
  boardList,
  selectingBoard = false,
  onOpenVisibility,
  open,
  setDrawerOpen,
  onOpenSettings,
  drawerGestureRef,
}) {
  const { showSnackbar, hideSnackbar, snackbar } = useSnackbarState();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const boardId = matchBoardPath(pathname)?.params.boardId;
  const { accessToken: token, username: currentUsername, email: currentEmail } = useSession();
  const isCurrentSession = useSessionGuard();
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  const { boards, loading, loadError, updateBoards } = boardList;
  const [actionError, setError] = useState(null);
  const error = actionError || (loadError && 'Couldn’t load boards.');
  const activeBoardName = boards.find((board) => String(board.id) === boardId)?.name;

  // Add board
  const [isAdding, setIsAdding] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');

  useEffect(() => {
    if (!token) {
      setIsAdding(false);
      setEditingBoard(null);
    }
  }, [token]);

  const onAdd = async () => {
    if (!newBoardName.trim()) return;
    if (!getSessionSnapshot().accessToken) {
      setError('Authentication required.');
      return;
    }
    if (!isCurrentSession()) return;
    setError(null);

    try {
      const created = await createBoard({ name: newBoardName, description: '' });
      if (!isCurrentSession()) return;
      updateBoards((prev) =>
        prev.some((board) => board.id === created.id) ? prev : [...prev, created],
      );

      setIsAdding(false);
      setNewBoardName('');
      showSnackbar('success', `Board "${created.name}" created!`);
    } catch (err) {
      if (!isCurrentSession()) return;
      setError(err?.message || err?.toString() || 'Unable to create board.');
    }
  };

  // Triple Dot Menu Functions
  const [tripleDotAnchorElement, setTripleDotAnchorElement] = useState(null);
  const [selectedBoard, setSelectedBoard] = useState(null);
  const tripleDotOpen = Boolean(tripleDotAnchorElement);
  const selectedBoardOwner = selectedBoard?.owner_details;
  const selectedBoardIsOwner =
    selectedBoardOwner &&
    ((currentUsername && selectedBoardOwner.username === currentUsername) ||
      (currentEmail && selectedBoardOwner.email === currentEmail));

  const handleTripleDotClick = (event, boards) => {
    event.stopPropagation();
    setTripleDotAnchorElement(event.currentTarget);
    setSelectedBoard(boards);
  };

  const handleTripleDotClose = () => {
    setTripleDotAnchorElement(null);
    // Keep permission-dependent items mounted until the whole menu finishes exiting.
  };

  // Rename board
  const hideBoard = async () => {
    const id = selectedBoard.id;
    handleTripleDotClose();
    try {
      await saveVisibility('board', id, false);
      if (!isCurrentSession()) return;
      updateBoards((prev) => prev.filter((board) => board.id !== id));
      if (String(id) === boardId) {
        setDrawerOpen(false);
        navigate('/');
      }
      showSnackbar('success', 'Board removed from your view. Restore it in Settings.');
    } catch {
      if (isCurrentSession()) setError('Couldn’t hide this board. Try again.');
    }
  };

  const conflictId = useId();
  const [busy, setBusy] = useState(false);
  const [editingBoard, setEditingBoard] = useState(null);
  const [editBoardName, setEditBoardName] = useState('');

  useEffect(() => {
    if (editingBoard && !boards.some((board) => board.id === editingBoard.id)) {
      setEditingBoard(null);
      setEditBoardName('');
    }
  }, [boards, editingBoard]);

  const startEditing = () => {
    setEditingBoard(selectedBoard);
    setEditBoardName(selectedBoard.name);
    handleTripleDotClose();
  };

  const handleWriteError = async (err, record, renaming) => {
    if (!isCurrentSession()) return;
    if (err.status === 409) {
      if (renaming) setEditingBoard({ ...record, conflict: true });
      else showSnackbar('warning', 'This board changed. Review it before deleting.');
    } else if (err.status === 403 || err.status === 404) {
      closeEdit();
      updateBoards((prev) => prev.filter((item) => item.id !== record.id));
      if (String(record.id) === boardId) navigate('/');
      showSnackbar('warning', 'This board is no longer available.');
    } else {
      setError(
        err?.message ||
          err?.toString() ||
          (renaming ? 'Unable to update board.' : 'Unable to delete board.'),
      );
      return;
    }
    await boardList.retry();
  };

  const onEdit = async () => {
    if (busy || editingBoard?.conflict) return;
    if (!editBoardName.trim()) return;
    if (!getSessionSnapshot().accessToken) {
      setError('Authentication required.');
      return;
    }
    if (!isCurrentSession()) return;
    setError(null);

    try {
      setBusy(true);
      const updated = await updateBoard(
        editingBoard.id,
        { name: editBoardName },
        editingBoard.updated_at,
      );
      if (!isCurrentSession()) return;
      updateBoards((prev) => prev.map((board) => (board.id === updated.id ? updated : board)));

      closeEdit();
      showSnackbar('success', `Board renamed to "${updated.name}".`);
    } catch (err) {
      await handleWriteError(err, editingBoard, true);
    } finally {
      setBusy(false);
    }
  };

  const closeEdit = () => {
    setEditingBoard(null);
    setEditBoardName('');
  };

  // Share Board
  const [sharingBoard, setSharingBoard] = useState(null);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);

  const openShareDialog = (board) => {
    hideSnackbar();
    setSharingBoard(board);
    setShareDialogOpen(true);
    handleTripleDotClose();
  };

  const updateSharedBoard = (updatedBoard) => {
    updateBoards((prev) =>
      prev.map((board) => (board.id === updatedBoard.id ? updatedBoard : board)),
    );
    setSharingBoard(updatedBoard);
  };

  const closeShareDialog = () => {
    setShareDialogOpen(false);
  };

  // Remove board
  const onDelete = async () => {
    if (busy || !selectedBoard) return;
    const { id, revision } = selectedBoard;
    if (!getSessionSnapshot().accessToken) {
      setError('Authentication required.');
      handleTripleDotClose();
      return;
    }
    if (!isCurrentSession()) return;
    setError(null);

    try {
      handleTripleDotClose();
      setBusy(true);
      await deleteBoard(id, revision);
      if (!isCurrentSession()) return;

      updateBoards((prev) => prev.filter((board) => board.id !== id));
      showSnackbar('success', 'Board deleted.');
      if (String(id) === String(boardId)) {
        navigate('/');
      }
    } catch (err) {
      await handleWriteError(err, selectedBoard, false);
    } finally {
      setBusy(false);
    }
  };

  // Manage Drawer
  const [expanded, setBoardDrawerOpen] = useState(false);
  const boardDrawerOpen = selectingBoard || expanded;
  const toggleBoardDrawer = () => setBoardDrawerOpen((prev) => !prev);
  const boardListRef = useRef(null);

  useLayoutEffect(() => {
    const list = boardListRef.current;
    const current = list?.querySelector('[aria-current="page"]');
    if (!boardDrawerOpen || !current) return;

    const positionMarker = () => {
      const { top, height } = current.getBoundingClientRect();
      const center = top - list.getBoundingClientRect().top + height / 2;
      list.style.setProperty('--board-center', `${center}px`);
    };
    positionMarker();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(positionMarker);
    observer.observe(list);
    return () => observer.disconnect();
  }, [boardDrawerOpen, boardId, boards, editingBoard, error]);

  const drawer = (
    <GestureDrawer
      gestureRef={drawerGestureRef}
      open={open}
      onClose={() => setDrawerOpen(false)}
      onOpen={() => setDrawerOpen(true)}
      anchor="right"
      transitionDuration={reduceMotion ? 0 : undefined}
      disableSwipeToOpen
      disableDiscovery
      hysteresis={0.08}
      minFlingVelocity={220}
      disableBackdropTransition
      ModalProps={{ keepMounted: true }}
      slotProps={{ paper: { className: styles.paper } }}
    >
      {open && snackbar}
      <Box className={styles.body}>
        <Typography
          variant="h4"
          align="center"
          gutterBottom
          sx={{ mt: 2, mx: 1.5, fontWeight: 'bold' }}
        >
          notoli
        </Typography>

        <Box component="nav" aria-label="Board navigation" sx={{ flex: 1, overflowY: 'auto' }}>
          <Divider sx={{ mx: 1, my: 0.1 }} />

          <List disablePadding sx={{ mt: 1, mb: 1 }}>
            {selectingBoard ? (
              <ListItemText primary="Board" sx={{ px: 2 }} />
            ) : (
              <ListItemButton
                onClick={toggleBoardDrawer}
                aria-expanded={boardDrawerOpen}
                sx={{ py: 0 }}
              >
                <ListItemText primary="Board" secondary={activeBoardName} />
                {boardDrawerOpen ? <ExpandLess /> : <ExpandMore />}
              </ListItemButton>
            )}

            <Collapse in={boardDrawerOpen} timeout="auto" unmountOnExit>
              <List ref={boardListRef} className={styles.boards} aria-label="Boards" sx={{ pb: 0 }}>
                <Divider sx={{ mx: 1, my: 0.1 }} />

                {!boards.length && loading && (
                  <Box component="li" sx={{ px: 2 }}>
                    <RequestStatus>Loading boards…</RequestStatus>
                  </Box>
                )}
                {error && (!loading || boards.length > 0) && (
                  <Box component="li" sx={{ p: 1 }}>
                    <RequestStatus
                      error
                      onRetry={actionError ? undefined : boardList.retry}
                      disabled={loading}
                    >
                      {error}
                    </RequestStatus>
                  </Box>
                )}
                {!loading && !error && !boards.length && (
                  <Box component="li" sx={{ px: 2, pt: 1.5 }}>
                    <Typography variant="body2">No boards in your view.</Typography>
                    <Button
                      startIcon={<TuneOutlined />}
                      onClick={onOpenVisibility}
                      aria-haspopup="dialog"
                    >
                      Board/List Visibility
                    </Button>
                  </Box>
                )}
                {boards.map((board, i) => (
                  <React.Fragment key={board.id}>
                    {i !== 0 && <Divider sx={{ mx: 2, my: 0.1 }} />}
                    {editingBoard?.id === board.id ? (
                      <>
                        <InlineTextEditor
                          editLabel="Board name"
                          busy={busy && !editingBoard.conflict}
                          conflictId={editingBoard.conflict ? conflictId : undefined}
                          value={editBoardName}
                          onChange={setEditBoardName}
                          onSubmit={onEdit}
                          onCancel={closeEdit}
                          containerSx={{ pl: 3, pr: 0, pt: 1.5, pb: 0.75, mr: 1 }}
                        />
                        {editingBoard.conflict && (
                          <Alert
                            severity="error"
                            id={conflictId}
                            sx={{
                              bgcolor: 'transparent',
                              color: 'var(--notebook-error)',
                              alignItems: 'center',
                              pl: 2,
                              py: 0,
                              '& .MuiAlert-icon': { color: 'inherit', mr: 1 },
                            }}
                          >
                            This board changed while you were editing. Close this draft and reopen
                            it to review the latest changes.
                          </Alert>
                        )}
                      </>
                    ) : (
                      <Box sx={{ display: 'flex', alignItems: 'center', pl: 3, pr: 1 }}>
                        <ListItemButton
                          component={Link}
                          to={`/board/${board.id}`}
                          aria-current={String(board.id) === boardId ? 'page' : undefined}
                          dense
                          sx={{ pl: 0, py: 0.75 }}
                        >
                          <ListItemText primary={board.name} />
                        </ListItemButton>
                        <IconButton
                          size="small"
                          sx={{ color: 'inherit' }}
                          disabled={busy || Boolean(editingBoard)}
                          aria-label={`Board actions for ${board.name}`}
                          aria-haspopup="menu"
                          aria-expanded={tripleDotOpen && selectedBoard?.id === board.id}
                          onClick={(event) => handleTripleDotClick(event, board)}
                        >
                          <MoreVert />
                        </IconButton>
                      </Box>
                    )}
                  </React.Fragment>
                ))}
              </List>

              <Divider sx={{ mx: 2, my: 0.1 }} />

              {/* Add board */}
              {!isAdding ? (
                <Button
                  sx={{
                    pl: 3,
                    pt: 1.5,
                    pb: 0.75,
                    fontWeight: 'bold',
                    bgcolor: 'background.paper',
                  }}
                  startIcon={<Add sx={{ fontSize: 20 }} />}
                  onClick={() => setIsAdding(true)}
                >
                  Add board
                </Button>
              ) : (
                <InlineTextEditor
                  value={newBoardName}
                  onChange={setNewBoardName}
                  onSubmit={onAdd}
                  onCancel={() => setIsAdding(false)}
                  placeholder="New Board Name..."
                  containerSx={{ pl: 3 }}
                />
              )}
            </Collapse>
          </List>
          <Divider sx={{ mx: 1, my: 0.1 }} />
        </Box>
        {token && (
          <NavigationDrawerFooter
            onOpenSettings={onOpenSettings}
            onPosted={() => setDrawerOpen(false)}
          />
        )}
      </Box>
      {/* Triple dot menu */}
      <Menu
        slotProps={{
          transition: {
            onExited: () => {
              if (!tripleDotOpen) setSelectedBoard(null);
            },
          },
        }}
        anchorEl={tripleDotAnchorElement}
        open={tripleDotOpen}
        onClose={handleTripleDotClose}
      >
        <MenuItem dense onClick={() => openShareDialog(selectedBoard)}>
          <Share />
          Share
        </MenuItem>
        {selectedBoardIsOwner && [
          <Divider key="rename-divider" sx={{ my: 0, mx: 1 }} />,
          <MenuItem key="rename" dense onClick={startEditing}>
            <Edit />
            Rename
          </MenuItem>,
          <Divider key="remove-divider" sx={{ my: 0, mx: 1 }} />,
          <MenuItem key="remove" dense onClick={onDelete}>
            <Delete />
            Remove
          </MenuItem>,
        ]}
        <Divider sx={{ my: 0, mx: 1 }} />
        <MenuItem dense onClick={hideBoard}>
          <VisibilityOff />
          Hide
        </MenuItem>
      </Menu>
      <BoardShareDialog
        key={sharingBoard?.id}
        open={shareDialogOpen}
        board={sharingBoard}
        onClose={closeShareDialog}
        onExited={() => setSharingBoard(null)}
        onBoardUpdated={updateSharedBoard}
      />
    </GestureDrawer>
  );

  // Hiding the current board closes the drawer and navigates to another board.
  return (
    <>
      {drawer}
      {!open && snackbar}
    </>
  );
}
