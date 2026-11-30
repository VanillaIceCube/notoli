import useSession, { useSessionGuard } from '../../hooks/authentication/useSession';
// ListTasksPage loads one list's tasks and adds task-specific completion behavior to board UI.
import { useCallback, useEffect, useId, useLayoutEffect, useState } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import { Box, Button, Checkbox, IconButton, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import DragIndicator from '@mui/icons-material/DragIndicator';
import MoreVert from '@mui/icons-material/MoreVert';
import { useLocation, useParams } from 'react-router';
import TaskDetailsDialog from '../../components/boards/TaskDetailsDialog';
import InlineTextEditor from '../../components/boards/InlineTextEditor';
import BoardPageShell from '../../components/boards/BoardPageShell';
import BoardRowActionMenu from '../../components/boards/BoardRowActionMenu';
import SortableRows, {
  SORTABLE_ROW_ROW_MIN_HEIGHT,
  DRAG_HANDLE_TOUCH_STYLE,
} from '../../components/boards/SortableRows';
import {
  createTask,
  deleteTask,
  fetchTasks,
  fetchSettings,
  fetchList as fetchListApi,
  fetchBoard as fetchBoardApi,
  reorderTasks,
  updateTask,
} from '../../services/boards/notoliApiClient';
import { rememberLastBoard } from '../../services/boards/lastBoard';
import { usePullToRefresh } from '../../hooks/boards/usePullToRefresh';
import useVisibleTasks from '../../hooks/boards/useVisibleTasks';

const TASK_STATUS_NOT_STARTED = 'Not Started';
const TASK_STATUS_COMPLETE = 'Complete';
const isTaskComplete = (task) => task.status === TASK_STATUS_COMPLETE;
const formatDocumentTitle = (boardName, listName) =>
  boardName && listName ? `Notoli - ${boardName} - ${listName}` : 'Notoli';

const rowSx = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  background: 'var(--surface-background)',
  color: 'var(--surface-text)',
  borderRadius: 1,
  width: '100%',
  minHeight: SORTABLE_ROW_ROW_MIN_HEIGHT,
  boxSizing: 'border-box',
};

const pageActionButtonSx = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'left',
  background: 'var(--surface-background)',
  color: 'var(--surface-text)',
};

export default function ListTasksPage({
  active = true,
  onPageReady = () => {},
  setAppBarHeader,
  settingsUpdate,
}) {
  const { boardId, listId } = useParams();
  const checklistId = useId();
  const location = useLocation();
  const { accessToken: token } = useSession();
  const isCurrentSession = useSessionGuard();
  const [boardName, setBoardName] = useState('');
  const [listName, setListName] = useState('');
  const [tasks, setTasks] = useState([]);
  const [settings, setSettings] = useState(settingsUpdate?.preferences ?? null);
  const descriptiveTaskModal = settings?.descriptive_task_modal === true;
  const visibleTasks = useVisibleTasks(tasks, settings?.auto_hide_timing ?? 'off');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isReordering, setIsReordering] = useState(false);
  const [actionMenuAnchorEl, setActionMenuAnchorEl] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const [isAdding, setIsAdding] = useState(false);
  const [newTaskText, setNewTaskText] = useState('');
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editedTaskText, setEditedTaskText] = useState('');
  const [detailTask, setDetailTask] = useState(null);
  const [roster, setRoster] = useState({ members: null, error: '' });
  const actionMenuOpen = Boolean(actionMenuAnchorEl);

  useEffect(() => {
    if (!detailTask) return;
    let active = true;
    setRoster({ members: null, error: '' });
    fetchBoardApi(boardId).then(
      (board) => {
        if (active) setRoster({ members: board.eligible_assignees ?? [], error: '' });
      },
      (err) => {
        if (active) setRoster({ members: null, error: err.message });
      },
    );
    return () => {
      active = false;
    };
  }, [boardId, detailTask]);

  useEffect(() => {
    if (!token) return;
    let latest = 0;
    if (settingsUpdate?.preferences) setSettings(settingsUpdate.preferences);
    async function refreshSettings() {
      const request = ++latest;
      try {
        const saved = await fetchSettings();
        if (request === latest) setSettings(saved);
      } catch {
        // Keep tasks accessible with the last known preference when offline.
      }
    }
    refreshSettings();
    window.addEventListener('focus', refreshSettings);
    return () => {
      latest++;
      window.removeEventListener('focus', refreshSettings);
    };
  }, [token, settingsUpdate]);

  // Preserve the AppBar's existing board-only behavior; its title is unrelated to the browser tab.
  useLayoutEffect(() => {
    if (!active) return;
    setAppBarHeader(location.state?.boardName || boardName || '');
  }, [active, boardId, boardName, location.state?.boardName, setAppBarHeader]);

  useEffect(() => {
    if (!active) return;
    document.title = formatDocumentTitle(
      location.state?.boardName || boardName,
      location.state?.listName || listName,
    );
  }, [active, boardName, listName, location.state?.boardName, location.state?.listName]);

  useEffect(() => {
    if (!loading) {
      onPageReady();
    }
  }, [loading, onPageReady]);

  const loadTasks = useCallback(async () => {
    if (!token || !isCurrentSession()) return;
    setLoading(true);
    try {
      const loadedTasks = await fetchTasks(listId);
      setTasks(loadedTasks);
      setError(null);
    } catch (err) {
      setError(err.toString());
    } finally {
      setLoading(false);
    }
  }, [token, listId, isCurrentSession]);

  const fetchListName = useCallback(async () => {
    if (!token || !isCurrentSession()) return;
    setListName('');

    if (!listId) return;
    try {
      const listData = await fetchListApi(listId);
      setListName(listData?.name ?? '');
    } catch (err) {
      setListName('');
      setError(err.toString());
    }
  }, [listId, token, isCurrentSession]);

  useEffect(() => {
    if (!listId) return;
    let cancelled = false;

    async function loadBoardName() {
      if (!boardId || !token || !isCurrentSession()) return;
      try {
        const boardData = await fetchBoardApi(boardId);
        if (!cancelled) setBoardName(boardData?.name ?? '');
      } catch (err) {
        if (cancelled) return;
        setBoardName('');
        setError(err.toString());
      }
    }

    rememberLastBoard(boardId);
    loadTasks();
    fetchListName();
    loadBoardName();
    return () => {
      cancelled = true;
    };
  }, [boardId, listId, token, loadTasks, fetchListName, isCurrentSession]);

  const closeActionMenu = () => {
    setActionMenuAnchorEl(null);
    setSelectedTask(null);
  };

  const closeEdit = () => {
    setEditingTaskId(null);
    setEditedTaskText('');
  };

  const enterReorderMode = () => {
    closeEdit();
    setIsAdding(false);
    closeActionMenu();
    setIsReordering(true);
  };

  const openActionMenu = (event, task) => {
    setActionMenuAnchorEl(event.currentTarget);
    setSelectedTask(task);
  };

  const addTask = async () => {
    if (!token || !isCurrentSession()) return;
    if (!newTaskText.trim()) return;
    setError(null);

    try {
      const created = await createTask(listId, newTaskText);
      setTasks((prev) => [...prev, created]);
      setIsAdding(false);
      setNewTaskText('');
    } catch (err) {
      setError(err.toString());
    }
  };

  const startEditingTask = () => {
    setEditingTaskId(selectedTask.id);
    setEditedTaskText(selectedTask.text);
    closeActionMenu();
  };

  const saveTaskEdit = async () => {
    if (!token || !isCurrentSession()) return;
    if (!editedTaskText.trim()) return;
    setError(null);

    try {
      const updated = await updateTask(editingTaskId, { text: editedTaskText });
      setTasks((prev) =>
        prev.map((task) => (task.id === updated.id ? { ...task, ...updated } : task)),
      );
      closeEdit();
    } catch (err) {
      setError(err.toString());
    }
  };

  const saveDetails = async (fields) => {
    if (!token || !isCurrentSession()) throw new Error('Sign in again to save this task.');
    if (detailTask.id) {
      const updated = await updateTask(detailTask.id, fields);
      if (isCurrentSession()) {
        setTasks((prev) => prev.map((task) => (task.id === updated.id ? updated : task)));
      }
      return updated;
    }
    const { text, ...details } = fields;
    const created = await createTask(listId, text, details);
    if (isCurrentSession()) {
      setTasks((prev) => [...prev, created]);
      setIsAdding(false);
      setNewTaskText('');
    }
    return created;
  };

  const toggleTaskCompletion = async (event, taskToToggle) => {
    if (!token || !isCurrentSession()) return;
    event.stopPropagation();
    const status = event.target.checked ? TASK_STATUS_COMPLETE : TASK_STATUS_NOT_STARTED;
    setError(null);
    setTasks((prev) =>
      prev.map((task) => (task.id === taskToToggle.id ? { ...task, status } : task)),
    );

    try {
      const updated = await updateTask(taskToToggle.id, { status });
      setTasks((prev) =>
        prev.map((task) => (task.id === updated.id ? { ...task, ...updated } : task)),
      );
    } catch (err) {
      setTasks((prev) =>
        prev.map((task) =>
          task.id === taskToToggle.id ? { ...task, status: taskToToggle.status } : task,
        ),
      );
      setError(err.toString());
    }
  };

  const pullToRefreshDisabled =
    loading ||
    isReordering ||
    isAdding ||
    Boolean(editingTaskId) ||
    Boolean(detailTask) ||
    actionMenuOpen;
  const { isRefreshing, pullDistance, refreshReady } = usePullToRefresh({
    enabled: !pullToRefreshDisabled,
    active,
    onRefresh: loadTasks,
  });

  const removeTask = async (id) => {
    if (!token || !isCurrentSession()) return;
    setError(null);

    try {
      await deleteTask(id);
      setTasks((prev) => prev.filter((task) => task.id !== id));
    } catch (err) {
      setError(err.toString());
    } finally {
      closeActionMenu();
    }
  };

  const reorderTasksAfterDrag = async ({ active, over }) => {
    if (!token || !isCurrentSession()) return;
    if (!over || active.id === over.id) return;

    const oldIndex = visibleTasks.findIndex((task) => task.id === active.id);
    const newIndex = visibleTasks.findIndex((task) => task.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const previousTasks = tasks;
    const reorderedRows = arrayMove(visibleTasks, oldIndex, newIndex);
    const displayedIds = new Set(visibleTasks.map((task) => task.id));
    let index = 0;
    const reorderedTasks = tasks.map((task) =>
      displayedIds.has(task.id) ? reorderedRows[index++] : task,
    );
    setTasks(reorderedTasks);
    setError(null);

    try {
      const updatedTasks = await reorderTasks(
        listId,
        reorderedTasks.map((task) => task.id),
      );
      setTasks(updatedTasks);
    } catch (err) {
      setTasks(previousTasks);
      setError(err.toString());
    }
  };

  const renderTaskRow = (task, handleProps = null) => {
    if (editingTaskId === task.id) {
      return (
        <InlineTextEditor
          value={editedTaskText}
          onChange={setEditedTaskText}
          onSubmit={saveTaskEdit}
          onCancel={closeEdit}
        />
      );
    }

    const complete = isTaskComplete(task);
    const checkboxId = `${checklistId}-${task.id}`;
    const titleInteractive = settings !== null && !isReordering;
    const titleProps = descriptiveTaskModal
      ? {
          component: 'button',
          type: 'button',
          onClick: () => setDetailTask(task),
          'aria-haspopup': 'dialog',
          'aria-label': `View ${task.text}`,
        }
      : { component: 'label', htmlFor: checkboxId };
    const taskRowSx = { ...rowSx, px: 1, py: 0.5, opacity: complete ? 0.72 : 1 };

    return (
      <Box
        data-testid={`${isReordering ? 'task-reorder-row' : 'task-row'}-${task.id}`}
        sx={taskRowSx}
      >
        <Checkbox
          id={checkboxId}
          checked={complete}
          onClick={(event) => event.stopPropagation()}
          onChange={isReordering ? undefined : (event) => toggleTaskCompletion(event, task)}
          sx={{
            color: 'var(--surface-text)',
            p: 0.5,
            mr: 1,
            pointerEvents: isReordering ? 'none' : 'auto',
            '&.Mui-checked': { color: 'var(--surface-text)' },
          }}
          slotProps={{
            input: { 'aria-label': `Mark ${task.text} complete` },
          }}
        />
        <Typography
          {...(titleInteractive ? titleProps : { component: 'span' })}
          variant="body1"
          sx={{
            p: 0,
            border: 0,
            color: 'inherit',
            bgcolor: 'transparent',
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            alignSelf: 'stretch',
            cursor: titleInteractive ? 'pointer' : 'inherit',
            overflowWrap: 'anywhere',
            fontWeight: 'bold',
            flexGrow: 1,
            fontSize: '1.1rem',
            textAlign: 'left',
            textDecoration: complete ? 'line-through' : 'none',
          }}
        >
          {task.text}
        </Typography>
        {isReordering ? (
          <IconButton
            size="small"
            aria-label={`Drag ${task.text}`}
            data-testid={`task-drag-handle-${task.id}`}
            sx={{ color: 'var(--surface-text)', cursor: 'grab' }}
            style={DRAG_HANDLE_TOUCH_STYLE}
            {...handleProps}
          >
            <DragIndicator />
          </IconButton>
        ) : (
          <IconButton
            size="small"
            aria-label={`Task actions for ${task.text}`}
            onClick={(event) => {
              event.stopPropagation();
              openActionMenu(event, task);
            }}
            sx={{ color: 'var(--surface-text)' }}
          >
            <MoreVert />
          </IconButton>
        )}
      </Box>
    );
  };

  return (
    <>
      <BoardPageShell
        title={isReordering ? 'Reorder Tasks' : listName}
        loading={loading}
        error={error}
        hasContent={tasks.length > 0}
        pullDistance={pullDistance}
        refreshReady={refreshReady}
        isRefreshing={isRefreshing}
      >
        <SortableRows
          rows={visibleTasks}
          allRows={tasks}
          emptyMessage={tasks.length ? 'No visible tasks.' : 'No tasks found.'}
          isReordering={isReordering}
          onDragEnd={reorderTasksAfterDrag}
          renderRow={renderTaskRow}
          testIdPrefix="task"
        />
        {isReordering ? (
          <Button variant="text" sx={pageActionButtonSx} onClick={() => setIsReordering(false)}>
            <Typography
              variant="body1"
              align="center"
              sx={{
                fontWeight: 'bold',
                fontSize: '1.1rem',
              }}
            >
              Done Reordering
            </Typography>
          </Button>
        ) : !isAdding ? (
          <Button
            variant="text"
            sx={pageActionButtonSx}
            startIcon={<Add />}
            onClick={() => setIsAdding(true)}
          >
            <Typography
              variant="body1"
              align="center"
              sx={{
                fontWeight: 'bold',
                fontSize: '1.1rem',
              }}
            >
              Add New
            </Typography>
          </Button>
        ) : (
          <InlineTextEditor
            onDetails={
              descriptiveTaskModal ? () => setDetailTask({ text: newTaskText }) : undefined
            }
            placeholder="New Task…"
            value={newTaskText}
            onChange={setNewTaskText}
            onSubmit={addTask}
            onCancel={() => setIsAdding(false)}
          />
        )}
      </BoardPageShell>

      <BoardRowActionMenu
        anchorEl={actionMenuAnchorEl}
        open={actionMenuOpen}
        onClose={closeActionMenu}
        onRename={startEditingTask}
        onReorder={enterReorderMode}
        onRemove={() => removeTask(selectedTask.id)}
        reorderDisabled={visibleTasks.length < 2}
      />
      {detailTask && (
        <TaskDetailsDialog
          key={detailTask.id ?? 'new'}
          task={tasks.find((task) => task.id === detailTask.id) ?? detailTask}
          boardName={boardName || location.state?.boardName}
          listName={listName || location.state?.listName}
          roster={roster}
          onClose={() => setDetailTask(null)}
          onSave={saveDetails}
        />
      )}
    </>
  );
}
