import useSession, { useSessionGuard } from '../../hooks/authentication/useSession';
// BoardListsPage loads one board's lists and plugs board-specific CRUD/navigation into board UI.
import { useCallback, useEffect, useId, useLayoutEffect, useState } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import { Alert, Button, IconButton, Paper, Typography } from '@mui/material';
import FormatListBulleted from '@mui/icons-material/FormatListBulleted';
import DragIndicator from '@mui/icons-material/DragIndicator';
import MoreVert from '@mui/icons-material/MoreVert';
import { useNavigate, useParams } from 'react-router';
import { useSnackbar } from '../../components/app-core/AppSnackbar';
import InlineTextEditor from '../../components/boards/InlineTextEditor';
import BoardPageShell, { BoardRowAction, RowMarker } from '../../components/boards/BoardPageShell';
import BoardRowActionMenu from '../../components/boards/BoardRowActionMenu';
import SortableRows, { DRAG_HANDLE_TOUCH_STYLE } from '../../components/boards/SortableRows';
import {
  createList,
  deleteList,
  fetchLists as fetchListsApi,
  fetchBoard as fetchBoardApi,
  reorderLists,
  saveVisibility,
  updateList,
} from '../../services/boards/notoliApiClient';
import { rememberLastBoard } from '../../services/boards/lastBoard';
import { usePageGestures } from '../../hooks/gestures/usePageGestures';

export default function BoardListsPage({
  active = true,
  paperRef,
  gesturesEnabled = true,
  onOpenDrawer,
  drawerGestureRef,
  onPageReady = () => {},
  setAppBarHeader,
  settingsRevision,
}) {
  const navigate = useNavigate();
  const { boardId } = useParams();
  const { accessToken: token } = useSession();
  const isCurrentSession = useSessionGuard();
  const { showSnackbar } = useSnackbar();
  const [boardName, setBoardName] = useState('');
  const [boardError, setBoardError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [lists, setLists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isReordering, setIsReordering] = useState(false);
  const [actionMenuAnchorEl, setActionMenuAnchorEl] = useState(null);
  const [selectedList, setSelectedList] = useState(null);
  const [isAdding, setIsAdding] = useState(false);
  const [newListName, setNewListName] = useState('');
  const conflictId = useId();
  const [busy, setBusy] = useState(false);
  const [editingList, setEditingList] = useState(null);
  const [editListName, setEditListName] = useState('');
  const actionMenuOpen = Boolean(actionMenuAnchorEl);

  useLayoutEffect(() => {
    if (!active) return;
    setAppBarHeader('');
  }, [active, setAppBarHeader]);

  useEffect(() => {
    if (!active) return;
    document.title = boardName ? `Notoli - ${boardName}` : 'Notoli';
  }, [active, boardName]);

  useEffect(() => {
    if (!loading) {
      onPageReady();
    }
  }, [loading, onPageReady]);

  const fetchLists = useCallback(async () => {
    if (!token || !isCurrentSession()) return;
    setLoading(true);
    try {
      const data = await fetchListsApi(boardId);
      if (!isCurrentSession()) return;
      setLists(data);
      setEditingList((current) =>
        current && data.some((row) => row.id === current.id) ? current : null,
      );
      setLoadError('');
    } catch (err) {
      if (!isCurrentSession()) return;
      if (err.status === 403 || err.status === 404) {
        setLists([]);
        closeEdit();
        setBoardName('');
        navigate('/');
        return;
      }
      setLoadError('Couldn’t load lists.');
    } finally {
      setLoading(false);
    }
  }, [token, boardId, isCurrentSession, navigate]);

  const fetchBoardName = useCallback(async () => {
    if (!token || !isCurrentSession()) return;
    setBoardName('');

    if (!boardId) return;

    try {
      const data = await fetchBoardApi(boardId);
      setBoardName(data?.name ?? '');
      setBoardError('');
    } catch {
      setBoardError('Couldn’t load the board name.');
    }
  }, [token, boardId, isCurrentSession]);

  useEffect(() => {
    if (boardId) {
      rememberLastBoard(boardId);
      fetchBoardName();
    }
  }, [boardId, fetchBoardName]);

  useEffect(() => {
    if (boardId) fetchLists();
  }, [boardId, fetchLists, settingsRevision]);

  const closeActionMenu = () => {
    setActionMenuAnchorEl(null);
    setSelectedList(null);
  };

  const closeEdit = () => {
    setEditingList(null);
    setEditListName('');
  };

  const startReordering = () => {
    closeEdit();
    setIsAdding(false);
    closeActionMenu();
    setIsReordering(true);
  };

  const openActionMenu = (event, list) => {
    event.stopPropagation();
    setActionMenuAnchorEl(event.currentTarget);
    setSelectedList(list);
  };

  const onAdd = async () => {
    if (!token || !isCurrentSession()) return;
    if (!newListName.trim()) return;
    setError(null);

    try {
      const created = await createList(boardId, {
        name: newListName,
        board: boardId,
        description: '',
      });
      setLists((prev) => [...prev, created]);
      setIsAdding(false);
      setNewListName('');
    } catch (err) {
      setError(err.message);
    }
  };

  const startEditing = () => {
    setEditingList(selectedList);
    setEditListName(selectedList.name);
    closeActionMenu();
  };

  const handleWriteError = async (err, record, renaming) => {
    if (!isCurrentSession()) return;
    if (err.status === 409) {
      if (renaming) setEditingList({ ...record, conflict: true });
      else showSnackbar('warning', 'This list changed. Review it before deleting.');
    } else if (err.status === 403 || err.status === 404) {
      closeEdit();
      setLists((prev) => prev.filter((item) => item.id !== record.id));
      showSnackbar('warning', 'This list is no longer available.');
    } else {
      setError(err.message);
      return;
    }
    await fetchLists();
  };

  const onEdit = async () => {
    if (busy || editingList?.conflict) return;
    if (!token || !isCurrentSession()) return;
    if (!editListName.trim()) return;
    setError(null);

    try {
      setBusy(true);
      const updated = await updateList(
        editingList.id,
        { name: editListName },
        editingList.updated_at,
      );
      if (!isCurrentSession()) return;
      setLists((prev) => prev.map((list) => (list.id === updated.id ? updated : list)));
      closeEdit();
    } catch (err) {
      await handleWriteError(err, editingList, true);
    } finally {
      setBusy(false);
    }
  };

  const editing = isReordering || isAdding || Boolean(editingList) || actionMenuOpen;
  const gestures = usePageGestures({
    enabled: gesturesEnabled && !editing,
    active,
    refreshEnabled: !loading,
    onOpenDrawer,
    drawerGestureRef,
    onRefresh: fetchLists,
  });

  const onDelete = async () => {
    if (busy || !selectedList) return;
    const { id, revision } = selectedList;
    if (!token || !isCurrentSession()) return;
    setError(null);

    try {
      closeActionMenu();
      setBusy(true);
      await deleteList(id, revision);
      if (!isCurrentSession()) return;
      setLists((prev) => prev.filter((list) => list.id !== id));
      showSnackbar('success', 'List deleted.');
    } catch (err) {
      await handleWriteError(err, selectedList, false);
    } finally {
      setBusy(false);
    }
  };

  const hideList = async () => {
    if (!token || !isCurrentSession()) return;
    const id = selectedList.id;
    setError(null);
    closeActionMenu();
    try {
      await saveVisibility('list', id, false);
      if (!isCurrentSession()) return;
      setLists((previous) => previous.filter((list) => list.id !== id));
      showSnackbar('success', 'List hidden. Restore it in Settings.');
    } catch {
      if (isCurrentSession()) setError('Couldn’t hide this list. Try again.');
    }
  };

  const onDragEnd = async ({ active, over }) => {
    if (!token || !isCurrentSession()) return;
    if (!over || active.id === over.id) return;

    const oldIndex = lists.findIndex((list) => list.id === active.id);
    const newIndex = lists.findIndex((list) => list.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const previousLists = lists;
    const reorderedLists = arrayMove(lists, oldIndex, newIndex);
    setLists(reorderedLists);
    setError(null);

    try {
      const updatedLists = await reorderLists(
        boardId,
        reorderedLists.map((list) => list.id),
      );
      setLists(updatedLists);
    } catch (err) {
      setLists(previousLists);
      setError(err.message);
    }
  };

  const renderListRow = (list, handleProps, index) => {
    const number = <RowMarker>{String(index + 1).padStart(2, '0')}</RowMarker>;
    if (editingList?.id === list.id) {
      return (
        <>
          <InlineTextEditor
            editLabel="List name"
            busy={busy && !editingList.conflict}
            conflictId={editingList.conflict ? conflictId : undefined}
            marker={number}
            value={editListName}
            onChange={setEditListName}
            onSubmit={onEdit}
            onCancel={closeEdit}
          />
          {editingList.conflict && (
            <Alert severity="error" id={conflictId}>
              This list changed while you were editing. Close this draft and reopen it to review the
              latest changes.
            </Alert>
          )}
        </>
      );
    }

    if (isReordering) {
      return (
        <Paper data-testid={`list-reorder-row-${list.id}`} variant="boardRow">
          {number}
          <Typography variant="boardRowTitle" align="left" sx={{ flexGrow: 1 }}>
            {list.name}
          </Typography>
          <IconButton
            size="small"
            aria-label={`Drag ${list.name}`}
            data-testid={`list-drag-handle-${list.id}`}
            color="inherit"
            sx={{ cursor: 'grab' }}
            style={DRAG_HANDLE_TOUCH_STYLE}
            {...handleProps}
          >
            <DragIndicator />
          </IconButton>
        </Paper>
      );
    }

    return (
      <Paper data-testid={`list-row-${list.id}`} variant="boardRow">
        <Button
          variant="text"
          data-testid={`list-row-button-${list.id}`}
          sx={{
            flexGrow: 1,
            minWidth: 0,
            px: 0,
            minHeight: 48,
            justifyContent: 'flex-start',
            textTransform: 'none',
          }}
          onClick={() =>
            navigate(`/board/${boardId}/list/${list.id}`, {
              state: { boardName, listName: list.name },
            })
          }
        >
          {number}
          <Typography variant="boardRowTitle" align="left">
            {list.name}
          </Typography>
        </Button>
        <IconButton
          size="small"
          disabled={busy || Boolean(editingList)}
          aria-label={`List actions for ${list.name}`}
          onClick={(event) => openActionMenu(event, list)}
          color="inherit"
        >
          <MoreVert />
        </IconButton>
      </Paper>
    );
  };

  return (
    <>
      <BoardPageShell
        paperRef={paperRef}
        title={isReordering ? 'Reorder Lists' : boardName}
        fallbackTitle="Board lists"
        loading={loading}
        loadingIcon={<FormatListBulleted fontSize="small" />}
        loadingLabel="Loading lists…"
        error={loadError || boardError || error}
        onRetry={loadError ? fetchLists : boardError ? fetchBoardName : undefined}
        hasContent={lists.length > 0 || isAdding}
        {...gestures}
      >
        <SortableRows
          rows={lists}
          emptyMarker={
            <RowMarker>
              <FormatListBulleted fontSize="small" />
            </RowMarker>
          }
          emptyMessage="No lists yet."
          isReordering={isReordering}
          onDragEnd={onDragEnd}
          renderRow={renderListRow}
          testIdPrefix="list"
        />
        {!isAdding ? (
          <BoardRowAction
            reordering={isReordering}
            onDone={() => setIsReordering(false)}
            onAdd={() => setIsAdding(true)}
          >
            Add list
          </BoardRowAction>
        ) : (
          <InlineTextEditor
            marker={
              <RowMarker>
                <FormatListBulleted fontSize="small" />
              </RowMarker>
            }
            placeholder="New List Name..."
            value={newListName}
            onChange={setNewListName}
            onSubmit={onAdd}
            onCancel={() => setIsAdding(false)}
          />
        )}
      </BoardPageShell>

      <BoardRowActionMenu
        anchorEl={actionMenuAnchorEl}
        open={actionMenuOpen}
        onClose={closeActionMenu}
        onRename={startEditing}
        onReorder={startReordering}
        onRemove={onDelete}
        onHide={hideList}
        reorderDisabled={lists.length < 2}
      />
    </>
  );
}
