import { lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useState } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import EditOutlined from '@mui/icons-material/EditOutlined';
import { Alert, Button, Checkbox, IconButton, Paper, Typography } from '@mui/material';
import CheckBoxOutlineBlank from '@mui/icons-material/CheckBoxOutlineBlank';
import DragIndicator from '@mui/icons-material/DragIndicator';
import MoreVert from '@mui/icons-material/MoreVert';
import { Link, useLocation, useParams } from 'react-router';
import { taskPath, taskReturnPath } from '../../utils/navigation';
import { isClosed, taskEditConflict, taskUpdateConflict } from '../../utils/taskStatus';
import { useSnackbar } from '../../components/app-core/AppSnackbar';
import InlineTextEditor from '../../components/boards/InlineTextEditor';
import BoardPageShell, { BoardRowAction, RowMarker } from '../../components/boards/BoardPageShell';
import BoardRowActionMenu from '../../components/boards/BoardRowActionMenu';
import SortableRows from '../../components/boards/SortableRows';
import styles from './ListTasksPage.module.css';
import {
  createTask,
  deleteTask,
  fetchTasks,
  fetchList as fetchListApi,
  reorderTasks,
  updateTask,
} from '../../services/boards/notoliApiClient';
import { rememberLastBoard } from '../../services/boards/lastBoard';
import useSession, { useSessionGuard } from '../../hooks/authentication/useSession';
import useBoardDetails from '../../hooks/boards/useBoardDetails';
import { usePageGestures } from '../../hooks/gestures/usePageGestures';
import useTaskSettings from '../../hooks/boards/useTaskSettings';
import useVisibleTasks from '../../hooks/boards/useVisibleTasks';

const TaskEditor = lazy(() => import('../../components/boards/TaskEditor'));
const formatDocumentTitle = (boardName, listName) =>
  boardName && listName ? `Notoli - ${boardName} - ${listName}` : 'Notoli';

export default function ListTasksPage({
  active = true,
  paperRef,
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
  const { showSnackbar } = useSnackbar();
  const { board, roster, refresh } = useBoardDetails(boardId);
  const boardName = board?.name || location.state?.boardName || '';
  const [listName, setListName] = useState(location.state?.listName || '');
  const [tasks, setTasks] = useState([]);
  const settings = useTaskSettings(settingsUpdate);
  const descriptiveTasks = settings?.descriptive_task_modal;
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [nameError, setNameError] = useState('');
  const [error, setError] = useState(null);
  const [isReordering, setIsReordering] = useState(false);
  const [actionMenuAnchorEl, setActionMenuAnchorEl] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const [isAdding, setIsAdding] = useState(false);
  const [newTaskText, setNewTaskText] = useState('');
  const [editingTask, setEditingTask] = useState(null);
  const [editedTaskText, setEditedTaskText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const conflictId = useId();
  const visibleTasks = useVisibleTasks(tasks, settings?.auto_hide_timing ?? 'off', editingTask?.id);
  const [editorOpen, setEditorOpen] = useState(false);
  const actionMenuOpen = Boolean(actionMenuAnchorEl);

  function openEditor() {
    refresh();
    setEditorOpen(true);
  }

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
      if (!isCurrentSession()) return;
      setTasks(loadedTasks);
      setEditingTask((draft) =>
        draft && loadedTasks.some((task) => task.id === draft.id) ? draft : null,
      );
      setLoadError('');
    } catch (err) {
      if (!isCurrentSession()) return;
      if (err.status === 403 || err.status === 404) {
        setTasks([]);
        setEditingTask(null);
      }
      setLoadError('Couldn’t load tasks.');
    } finally {
      setLoading(false);
    }
  }, [token, listId, isCurrentSession]);

  const loadListName = useCallback(async () => {
    try {
      const list = await fetchListApi(listId);
      setListName(list.name);
      setNameError('');
    } catch {
      setNameError('Couldn’t load the list name.');
    }
  }, [listId]);

  useEffect(() => {
    rememberLastBoard(boardId);
    loadTasks();
    loadListName();
  }, [boardId, loadListName, loadTasks]);

  const closeActionMenu = () => {
    setActionMenuAnchorEl(null);
    setSelectedTask(null);
  };

  const closeEdit = () => {
    setEditingTask(null);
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

  async function updateListTask({ id, updated_at }, fields) {
    const updated = await updateTask(id, fields, updated_at);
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
      setError(err.message);
    }
  };

  const startEditingTask = () => {
    setEditingTask(selectedTask);
    setEditedTaskText(selectedTask.text);
    closeActionMenu();
  };

  async function handleWriteFailure(err, task, action) {
    if (!isCurrentSession()) return;
    if (err.status === 403 || err.status === 404) {
      if (action === 'rename') closeEdit();
      setTasks((prev) => (err.status === 403 ? [] : prev.filter((row) => row.id !== task.id)));
      showSnackbar('warning', 'This task is no longer available.');
    } else if (err.status === 409) {
      if (action === 'rename') setEditingTask({ ...task, conflict: true });
      else
        showSnackbar(
          'warning',
          action === 'delete'
            ? 'This task changed. Review it before deleting.'
            : taskUpdateConflict,
        );
    } else {
      setError(err.message);
      return;
    }
    await loadTasks();
  }

  const saveTaskEdit = async () => {
    if (!token || !isCurrentSession()) return;
    if (savingEdit || editingTask.conflict || !editedTaskText.trim()) return;
    setSavingEdit(true);
    setError(null);

    try {
      await updateListTask(editingTask, { text: editedTaskText });
      closeEdit();
    } catch (err) {
      await handleWriteFailure(err, editingTask, 'rename');
    } finally {
      setSavingEdit(false);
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
      await updateListTask(taskToToggle, { status });
    } catch (err) {
      setTasks((prev) =>
        prev.map((task) =>
          task.id === taskToToggle.id ? { ...task, status: taskToToggle.status } : task,
        ),
      );
      await handleWriteFailure(err, taskToToggle, 'toggle');
    }
  };

  const editing = isReordering || isAdding || Boolean(editingTask) || deleting || actionMenuOpen;
  const gestures = usePageGestures({
    enabled: gesturesEnabled && !editing,
    active,
    refreshEnabled: !loading,
    onOpenDrawer,
    drawerGestureRef,
    onRefresh: loadTasks,
  });

  const removeTask = async () => {
    if (deleting || !selectedTask || !token || !isCurrentSession()) return;
    const { id, updated_at } = selectedTask;
    closeActionMenu();
    setDeleting(true);
    setError(null);

    try {
      await deleteTask(id, updated_at);
      if (!isCurrentSession()) return;
      setTasks((prev) => prev.filter((task) => task.id !== id));
      showSnackbar('success', 'Task deleted.');
    } catch (err) {
      await handleWriteFailure(err, selectedTask, 'delete');
    } finally {
      setDeleting(false);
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
      setError(err.message);
    }
  };

  const renderTaskRow = (task, handleProps = null) => {
    if (editingTask?.id === task.id) {
      return (
        <>
          <InlineTextEditor
            editLabel="Task title"
            busy={savingEdit && !editingTask.conflict}
            conflictId={editingTask.conflict ? conflictId : undefined}
            marker={
              <RowMarker>
                <EditOutlined fontSize="small" />
              </RowMarker>
            }
            value={editedTaskText}
            onChange={setEditedTaskText}
            onSubmit={saveTaskEdit}
            onCancel={closeEdit}
          />
          {editingTask.conflict && (
            <Alert id={conflictId} severity="error">
              {taskEditConflict}
            </Alert>
          )}
        </>
      );
    }

    const complete = isClosed(task.status);
    const checkboxId = `${checklistId}-${task.id}`;
    const titleInteractive = settings !== null && !isReordering && !editingTask;

    return (
      <Paper
        data-testid={`${isReordering ? 'task-reorder-row' : 'task-row'}-${task.id}`}
        variant="boardRow"
        className={styles.row}
        data-complete={complete || undefined}
      >
        <Checkbox
          id={checkboxId}
          disabled={Boolean(editingTask)}
          checked={complete}
          onClick={(event) => event.stopPropagation()}
          onChange={isReordering ? undefined : (event) => toggleTaskCompletion(event, task)}
          sx={{
            color: 'primary.main',
            width: 38,
            height: 44,
            mr: '12px',
            pointerEvents: isReordering ? 'none' : 'auto',
          }}
          slotProps={{
            input: { 'aria-label': `Mark ${task.text} complete`, 'data-page-gesture-start': true },
          }}
        />
        {titleInteractive && descriptiveTasks ? (
          <Button
            component={Link}
            to={taskPath(boardId, task.id, listId)}
            state={{ from: taskReturnPath(boardId, listId) }}
            data-page-gesture-start
            aria-label={`View ${task.text}`}
            sx={{ flexGrow: 1, minWidth: 0, alignSelf: 'stretch', p: 0, textTransform: 'none' }}
          >
            <Typography variant="boardRowTitle" align="left" className={styles.taskTitle}>
              {task.text}
            </Typography>
          </Button>
        ) : (
          <Typography
            component={titleInteractive ? 'label' : 'span'}
            htmlFor={titleInteractive ? checkboxId : undefined}
            data-page-gesture-start={titleInteractive || undefined}
            variant="boardRowTitle"
            className={styles.taskTitle}
          >
            {task.text}
          </Typography>
        )}
        {isReordering ? (
          <IconButton
            size="small"
            aria-label={`Drag ${task.text}`}
            data-testid={`task-drag-handle-${task.id}`}
            color="inherit"
            sx={{ cursor: 'grab' }}
            {...handleProps}
          >
            <DragIndicator />
          </IconButton>
        ) : (
          <IconButton
            size="small"
            disabled={Boolean(editingTask) || deleting}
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
        paperRef={paperRef}
        title={isReordering ? 'Reorder Tasks' : listName}
        fallbackTitle="List tasks"
        loading={loading}
        loadingIcon={<CheckBoxOutlineBlank fontSize="small" />}
        loadingLabel="Loading tasks…"
        error={loadError || nameError || roster.error || error}
        onRetry={
          loadError ? loadTasks : nameError ? loadListName : roster.error ? refresh : undefined
        }
        hasContent={tasks.length > 0 || isAdding}
        {...gestures}
      >
        <SortableRows
          rows={visibleTasks}
          allRows={tasks}
          emptyMarker={
            <RowMarker>
              <CheckBoxOutlineBlank fontSize="small" />
            </RowMarker>
          }
          emptyMessage={tasks.length ? 'No visible tasks.' : 'No tasks yet.'}
          isReordering={isReordering}
          onDragEnd={reorderTasksAfterDrag}
          renderRow={renderTaskRow}
          testIdPrefix="task"
        />
        {!isAdding ? (
          <BoardRowAction
            reordering={isReordering}
            onDone={() => setIsReordering(false)}
            onAdd={() => setIsAdding(true)}
          >
            Add task
          </BoardRowAction>
        ) : (
          <InlineTextEditor
            marker={
              <RowMarker>
                <CheckBoxOutlineBlank fontSize="small" />
              </RowMarker>
            }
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
        onRemove={removeTask}
        reorderDisabled={visibleTasks.length < 2}
      />
      {descriptiveTasks && editorOpen && (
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
