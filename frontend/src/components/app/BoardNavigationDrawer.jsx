import { useSnackbarState } from '../app-core/AppSnackbar';
import RequestStatus from '../app-core/RequestStatus';
import NavigationDrawerFooter from '../app-core/NavigationDrawerFooter';
import GestureDrawer from '../app-core/GestureDrawer';
import RouteContent from '../app-core/RouteContent';
import useSession, { useSessionGuard } from '../../hooks/authentication/useSession';
import { getSessionSnapshot } from '../../services/authentication/sessionState';
import { lazy, startTransition, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
  Button,
  IconButton,
  Menu,
  MenuItem,
  useMediaQuery,
} from '@mui/material';
import Close from '@mui/icons-material/Close';
import DashboardOutlined from '@mui/icons-material/DashboardOutlined';
import ViewKanbanOutlined from '@mui/icons-material/ViewKanbanOutlined';
import Add from '@mui/icons-material/Add';
import CheckRounded from '@mui/icons-material/CheckRounded';
import Delete from '@mui/icons-material/Delete';
import Edit from '@mui/icons-material/Edit';
import Reorder from '@mui/icons-material/Reorder';
import DragIndicator from '@mui/icons-material/DragIndicator';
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

const SortableRows = lazy(() => import('../boards/SortableRows'));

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
  const [reorderFrom, setReorderFrom] = useState(null);
  const reordering = reorderFrom !== null && boards.length > 1;
  const returnFocusIdRef = useRef(null);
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

  function startReordering() {
    handleTripleDotClose();
    // Keep the board links visible until the drag handles are ready on first use.
    startTransition(() => setReorderFrom(selectedBoard.id));
  }

  function finishReordering() {
    returnFocusIdRef.current = reorderFrom;
    setReorderFrom(null);
  }

  function onBoardDrop({ active, over }) {
    if (!over || active.id === over.id || !isCurrentSession()) return;
    if (!boardList.moveBoard(active.id, over.id)) {
      showSnackbar('error', 'Couldn’t save this board order in your browser. Try again.');
    }
  }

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

  useEffect(() => {
    if (!open) {
      setTripleDotAnchorElement(null);
      setShareDialogOpen(false);
    }
    if (!open || boards.length < 2) setReorderFrom(null);
  }, [open, boards.length]);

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
  const toggleBoardDrawer = () => {
    setReorderFrom(null);
    setBoardDrawerOpen((prev) => !prev);
  };
  const boardListRef = useRef(null);

  useLayoutEffect(() => {
    const list = boardListRef.current;
    if (!reordering && returnFocusIdRef.current !== null) {
      list?.querySelector(`[data-board-actions="${returnFocusIdRef.current}"]`)?.focus();
      returnFocusIdRef.current = null;
    }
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
  }, [boardDrawerOpen, boardId, boards, editingBoard, error, reordering]);

  const drawer = (
    <GestureDrawer
      gestureRef={drawerGestureRef}
      open={open}
      onClose={(event, reason) => {
        if (reordering && reason === 'escapeKeyDown') {
          if (!boardListRef.current?.querySelector('[aria-pressed="true"]')) finishReordering();
          return;
        }
        setDrawerOpen(false);
      }}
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
        <Box sx={{ display: 'flex', alignItems: 'center', minHeight: 64, pl: 2, pr: 1 }}>
          <Typography variant="wordmark" component="div" sx={{ mr: 'auto' }}>
            <img src="/notoli-mark.svg" alt="" width="26" height="26" />
            <span>notoli</span>
          </Typography>
          <IconButton
            aria-label="Close navigation"
            color="inherit"
            sx={{ width: 44, height: 44 }}
            onClick={() => setDrawerOpen(false)}
          >
            <Close fontSize="small" />
          </IconButton>
        </Box>
        <Box component="nav" aria-label="Board navigation" sx={{ flex: 1, overflowY: 'auto' }}>
          <Divider />

          <List component="div" disablePadding sx={{ mt: 1, mb: 1 }}>
            <ListItemButton
              onClick={toggleBoardDrawer}
              aria-expanded={boardDrawerOpen}
              disabled={selectingBoard}
              sx={{ py: 0, minHeight: 50, '&.Mui-disabled': { opacity: 1 } }}
            >
              <ListItemIcon>
                <DashboardOutlined fontSize="small" />
              </ListItemIcon>
              <ListItemText
                primary="Board"
                secondary={activeBoardName}
                slotProps={{ secondary: { noWrap: true, title: activeBoardName } }}
              />
              {!selectingBoard && (boardDrawerOpen ? <ExpandLess /> : <ExpandMore />)}
            </ListItemButton>

            <Collapse in={boardDrawerOpen} timeout="auto" unmountOnExit>
              <Divider sx={{ mx: 1 }} />
              <RouteContent>
                <List
                  ref={boardListRef}
                  component={reordering ? 'div' : 'ul'}
                  className={reordering ? styles.reordering : styles.boards}
                  aria-label="Boards"
                  disablePadding
                >
                  {!boards.length && loading && (
                    <Box component="li" sx={{ px: 2 }}>
                      <RequestStatus>Loading boards…</RequestStatus>
                    </Box>
                  )}
                  {error && (!loading || boards.length > 0) && (
                    <Box component={reordering ? 'div' : 'li'} sx={{ p: 1 }}>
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
                  {reordering ? (
                    <SortableRows
                      rows={boards}
                      isReordering
                      testIdPrefix="board"
                      onDragEnd={onBoardDrop}
                      renderRow={(board, handleProps) => (
                        <Box
                          className={styles.sortableBoard}
                          aria-current={String(board.id) === boardId ? 'page' : undefined}
                        >
                          <ListItemIcon>
                            <ViewKanbanOutlined fontSize="small" />
                          </ListItemIcon>
                          <ListItemText primary={board.name} />
                          <IconButton
                            autoFocus={board.id === reorderFrom}
                            aria-label={`Drag ${board.name}`}
                            sx={{ color: 'inherit', width: 44, height: 44, cursor: 'grab' }}
                            {...handleProps}
                          >
                            <DragIndicator fontSize="small" />
                          </IconButton>
                        </Box>
                      )}
                    />
                  ) : (
                    boards.map((board) => (
                      <li key={board.id}>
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
                                This board changed while you were editing. Close this draft and
                                reopen it to review the latest changes.
                              </Alert>
                            )}
                          </>
                        ) : (
                          <Box sx={{ display: 'flex', alignItems: 'center', pr: 1 }}>
                            <ListItemButton
                              component={Link}
                              to={`/board/${board.id}`}
                              aria-current={String(board.id) === boardId ? 'page' : undefined}
                              sx={{ minWidth: 0, minHeight: 50, pl: 3, pr: 1, py: 0.75 }}
                            >
                              <ListItemIcon>
                                <ViewKanbanOutlined fontSize="small" />
                              </ListItemIcon>
                              <ListItemText primary={board.name} />
                            </ListItemButton>
                            <IconButton
                              sx={{ color: 'inherit', width: 44, height: 44 }}
                              disabled={busy || Boolean(editingBoard)}
                              data-board-actions={board.id}
                              aria-label={`Board actions for ${board.name}`}
                              aria-haspopup="menu"
                              aria-expanded={tripleDotOpen && selectedBoard?.id === board.id}
                              onClick={(event) => handleTripleDotClick(event, board)}
                            >
                              <MoreVert fontSize="small" />
                            </IconButton>
                          </Box>
                        )}
                        <Divider sx={{ mx: 2 }} />
                      </li>
                    ))
                  )}
                </List>
              </RouteContent>

              {!isAdding ? (
                <ListItemButton
                  component="button"
                  type="button"
                  sx={{ pl: 3, width: '100%', minHeight: 50 }}
                  onClick={reordering ? finishReordering : () => setIsAdding(true)}
                >
                  <ListItemIcon aria-hidden="true">
                    {reordering ? <CheckRounded fontSize="small" /> : <Add fontSize="small" />}
                  </ListItemIcon>
                  <ListItemText primary={reordering ? 'Done reordering' : 'Add board'} />
                </ListItemButton>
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
              <Divider sx={{ mx: 1 }} />
            </Collapse>
          </List>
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
        ]}
        <Divider sx={{ my: 0, mx: 1 }} />
        <MenuItem dense onClick={startReordering} disabled={boards.length < 2 || isAdding}>
          <Reorder />
          Reorder
        </MenuItem>
        <Divider sx={{ my: 0, mx: 1 }} />
        <MenuItem dense onClick={hideBoard}>
          <VisibilityOff />
          Hide
        </MenuItem>
        {selectedBoardIsOwner && [
          <Divider key="remove-divider" sx={{ my: 0, mx: 1 }} />,
          <MenuItem key="remove" dense onClick={onDelete}>
            <Delete />
            Remove
          </MenuItem>,
        ]}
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
