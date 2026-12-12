import { lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useState } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import { Button, Checkbox, IconButton, Paper, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import DragIndicator from '@mui/icons-material/DragIndicator';
import MoreVert from '@mui/icons-material/MoreVert';
import ArticleOutlined from '@mui/icons-material/ArticleOutlined';
import { Link, useLocation, useParams } from 'react-router';
import { taskPath } from '../../utils/navigation';
import { isClosed } from '../../utils/taskStatus';
import InlineTextEditor from '../../components/boards/InlineTextEditor';
import BoardPageShell from '../../components/boards/BoardPageShell';
import BoardRowActionMenu from '../../components/boards/BoardRowActionMenu';
import SortableRows, { DRAG_HANDLE_TOUCH_STYLE } from '../../components/boards/SortableRows';
import styles from './ListTasksPage.module.css';
import {
  createTask,
  deleteTask,
  fetchTasks,
  fetchSettings,
  fetchList as fetchListApi,
  reorderTasks,
  updateTask,
} from '../../services/boards/notoliApiClient';
import { rememberLastBoard } from '../../services/boards/lastBoard';
import useSession, { useSessionGuard } from '../../hooks/authentication/useSession';
import useBoardDetails from '../../hooks/boards/useBoardDetails';
import { usePageGestures } from '../../hooks/gestures/usePageGestures';
import useVisibleTasks from '../../hooks/boards/useVisibleTasks';

const TaskEditor = lazy(() => import('../../components/boards/TaskEditor'));
const formatDocumentTitle = (boardName, listName) =>
  boardName && listName ? `Notoli - ${boardName} - ${listName}` : 'Notoli';

export default function ListTasksPage({
  active = true,
  gesturesEnabled = true,
  onOpenDrawer,
  drawerGestureRef,
  onPageReady = () => {},
  setAppBarHeader,
  settingsUpdate,
}) {
  const { boardId, listId } = useParams();
  const checklistId = useId();
  const location = useLocation();
  const { accessToken: token } = useSession();
  const isCurrentSession = useSessionGuard();
  const { board, roster, refresh } = useBoardDetails(boardId);
  const boardName = board?.name || location.state?.boardName || '';
  const [listName, setListName] = useState(location.state?.listName || '');
  const [tasks, setTasks] = useState([]);
  const [settings, setSettings] = useState(settingsUpdate?.preferences ?? null);
  const descriptiveTasks = settings?.descriptive_task_modal;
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
  const [editorOpen, setEditorOpen] = useState(false);
  const actionMenuOpen = Boolean(actionMenuAnchorEl);

  function openEditor() {
    refresh();
    setEditorOpen(true);
  }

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

  useLayoutEffect(() => {
    if (active) setAppBarHeader(boardName);
  }, [active, boardName, setAppBarHeader]);

  useEffect(() => {
    if (!active) return;
    document.title = formatDocumentTitle(boardName, listName);
  }, [active, boardName, listName]);

  useEffect(() => {
    if (!loading) onPageReady();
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

  useEffect(() => {
    rememberLastBoard(boardId);
    loadTasks();
    fetchListApi(listId).then(
      (list) => setListName(list.name),
      (err) => setError(err.toString()),
    );
  }, [boardId, listId, loadTasks]);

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

  async function createListTask(fields) {
    if (!token || !isCurrentSession()) throw new Error('Sign in again to save this task.');
    const created = await createTask(listId, fields);
    if (isCurrentSession()) {
      setTasks((tasks) => [...tasks, created]);
      setIsAdding(false);
      setNewTaskText('');
    }
  }

  async function updateListTask(id, fields) {
    const updated = await updateTask(id, fields);
    if (isCurrentSession()) {
      setTasks((tasks) => tasks.map((task) => (task.id === id ? { ...task, ...updated } : task)));
    }
  }

  const addTask = async () => {
    if (!newTaskText.trim()) return;
    setError(null);

    try {
      await createListTask({ text: newTaskText });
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
      await updateListTask(editingTaskId, { text: editedTaskText });
      closeEdit();
    } catch (err) {
      setError(err.toString());
    }
  };

  const toggleTaskCompletion = async (event, taskToToggle) => {
    if (!token || !isCurrentSession()) return;
    event.stopPropagation();
    const status = event.target.checked ? 'Complete' : 'Not Started';
    setError(null);
    setTasks((prev) =>
      prev.map((task) => (task.id === taskToToggle.id ? { ...task, status } : task)),
    );

    try {
      await updateListTask(taskToToggle.id, { status });
    } catch (err) {
      setTasks((prev) =>
        prev.map((task) =>
          task.id === taskToToggle.id ? { ...task, status: taskToToggle.status } : task,
        ),
      );
      setError(err.toString());
    }
  };

  const editing = isReordering || isAdding || Boolean(editingTaskId) || actionMenuOpen;
  const gestures = usePageGestures({
    enabled: gesturesEnabled && !editing,
    active,
    refreshEnabled: !loading,
    onOpenDrawer,
    drawerGestureRef,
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

    const complete = isClosed(task.status);
    const checkboxId = `${checklistId}-${task.id}`;
    const noteUrl = taskPath(boardId, task.id, listId);
    const titleInteractive = settings !== null && !isReordering;
    const titleProps = descriptiveTasks
      ? {
          component: Link,
          to: noteUrl,
          'aria-label': `View ${task.text}`,
        }
      : { component: 'label', htmlFor: checkboxId, 'data-page-gesture-start': true };

    return (
      <Paper
        data-testid={`${isReordering ? 'task-reorder-row' : 'task-row'}-${task.id}`}
        variant="boardRow"
        className={styles.row}
        data-complete={complete || undefined}
        sx={{ px: 1, py: 0.5 }}
      >
        <Checkbox
          id={checkboxId}
          checked={complete}
          onClick={(event) => event.stopPropagation()}
          onChange={isReordering ? undefined : (event) => toggleTaskCompletion(event, task)}
          sx={{
            color: 'primary.main',
            p: 0.5,
            mr: 1,
            pointerEvents: isReordering ? 'none' : 'auto',
          }}
          slotProps={{
            input: { 'aria-label': `Mark ${task.text} complete` },
          }}
        />
        <Typography
          {...(titleInteractive ? titleProps : { component: 'span' })}
          variant="boardRowTitle"
          className={styles.taskTitle}
        >
          {task.text}
        </Typography>
        {!isReordering && !descriptiveTasks && (
          <IconButton
            component={Link}
            to={noteUrl}
            size="small"
            color="inherit"
            aria-label={`View ${task.text}`}
          >
            <ArticleOutlined fontSize="small" />
          </IconButton>
        )}
        {isReordering ? (
          <IconButton
            size="small"
            aria-label={`Drag ${task.text}`}
            data-testid={`task-drag-handle-${task.id}`}
            color="inherit"
            sx={{ cursor: 'grab' }}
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
            color="inherit"
          >
            <MoreVert />
          </IconButton>
        )}
      </Paper>
    );
  };

  return (
    <>
      <BoardPageShell
        title={isReordering ? 'Reorder Tasks' : listName}
        fallbackTitle="List tasks"
        loading={loading}
        error={error || roster.error}
        hasContent={tasks.length > 0}
        {...gestures}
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
          <Button variant="boardRowAction" onClick={() => setIsReordering(false)}>
            <Typography variant="boardRowTitle" align="center">
              Done Reordering
            </Typography>
          </Button>
        ) : !isAdding ? (
          <Button variant="boardRowAction" startIcon={<Add />} onClick={() => setIsAdding(true)}>
            <Typography variant="boardRowTitle" align="center">
              Add New
            </Typography>
          </Button>
        ) : (
          <InlineTextEditor
            onDetails={descriptiveTasks ? openEditor : undefined}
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
      {editorOpen && (
        <Suspense fallback={null}>
          <TaskEditor
            initialTitle={newTaskText}
            boardName={boardName}
            listName={listName}
            roster={roster}
            onClose={() => setEditorOpen(false)}
            onSave={createListTask}
          />
        </Suspense>
      )}
    </>
  );
}
