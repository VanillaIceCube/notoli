import { useEffect, useLayoutEffect, useState } from 'react';
import {
  Alert,
  Button,
  Container,
  Drawer,
  IconButton,
  Paper,
  Typography,
  useMediaQuery,
} from '@mui/material';
import EditOutlined from '@mui/icons-material/EditOutlined';
import CloseRounded from '@mui/icons-material/CloseRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import SubjectOutlined from '@mui/icons-material/SubjectOutlined';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import KeyboardArrowUpRounded from '@mui/icons-material/KeyboardArrowUpRounded';
import { Navigate, useParams, useSearchParams } from 'react-router';
import { taskReturnPath } from '../../utils/navigation';
import useTaskSettings from '../../hooks/boards/useTaskSettings';
import useSession from '../../hooks/authentication/useSession';
import useBoardDetails from '../../hooks/boards/useBoardDetails';
import { TaskProperties, TicketRecord } from '../../components/boards/TaskEditor';
import TaskActivity from '../../components/boards/TaskActivity';
import { fetchTask, updateTask } from '../../services/boards/notoliApiClient';
import styles from './TaskPage.module.css';

function TaskTitle({ text, writable, saving, save }) {
  const [draft, setDraft] = useState(null);
  if (!writable || draft === null) {
    return (
      <header className={styles.header}>
        <Typography component="h1" variant="h4" align="center">
          {text}
        </Typography>
        {writable && (
          <IconButton aria-label="Edit title" color="inherit" onClick={() => setDraft(text)}>
            <EditOutlined fontSize="small" />
          </IconButton>
        )}
      </header>
    );
  }

  async function submit(event) {
    event.preventDefault();
    if (await save('text', draft.trim())) setDraft(null);
  }

  return (
    <form className={styles.titleForm} onSubmit={submit}>
      <input
        aria-label="Title"
        maxLength={255}
        required
        autoFocus
        value={draft}
        disabled={saving}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setDraft(null);
        }}
      />
      <IconButton aria-label="Cancel title edit" disabled={saving} onClick={() => setDraft(null)}>
        <CloseRounded />
      </IconButton>
      <IconButton aria-label="Save title" type="submit" disabled={saving || !draft.trim()}>
        <CheckRounded />
      </IconButton>
    </form>
  );
}

export default function TaskPage({ settingsUpdate, ...page }) {
  const settings = useTaskSettings(settingsUpdate);
  const { boardId } = useParams();
  const [search] = useSearchParams();
  const listId = search.get('list');
  const disabled = settings && !settings.descriptive_task_modal;
  const { onPageReady } = page;

  useEffect(() => {
    // Retire the previous list so the redirect reloads it with the new preference.
    if (disabled) onPageReady();
  }, [disabled, onPageReady]);

  if (!settings) return <p role="status">Loading note…</p>;
  if (disabled) {
    return <Navigate replace to={taskReturnPath(boardId, listId)} />;
  }
  return <TaskNote {...page} listId={listId} />;
}

function TaskNote({ active, onPageReady, setAppBarHeader, listId }) {
  const { boardId, taskId } = useParams();
  const { username } = useSession();
  const { board, roster, refresh } = useBoardDetails(boardId);
  const phone = useMediaQuery('(max-width: 540px)');
  const [task, setTask] = useState(null);
  const [unavailable, setUnavailable] = useState(null);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [description, setDescription] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [writable, setWritable] = useState(true);
  const taskTitle = unavailable ? null : task?.text;
  const listName = task?.lists.find((list) => String(list.id) === listId)?.name;
  const loaded = Boolean(task || unavailable || refreshFailed);

  function makeReadOnly() {
    setWritable(false);
    setDrawerOpen(false);
    setDescription(null);
    setSaveError(null);
  }

  useEffect(() => {
    // Pause polling during a save so an older response cannot replace the edit.
    if (saving || unavailable) return;
    let ignore = false;
    let timer;
    async function loadTask() {
      try {
        const latest = await fetchTask(taskId, boardId);
        if (ignore) return;
        setTask(latest);
        setRefreshFailed(false);
      } catch (err) {
        if (ignore) return;
        if (err.status === 403 || err.status === 404) {
          setUnavailable(err.status);
          return;
        }
        setRefreshFailed(true);
      }
      timer = setTimeout(loadTask, 4000);
    }
    if (loaded) timer = setTimeout(loadTask, 4000);
    else loadTask();
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [boardId, taskId, loaded, saving, unavailable]);

  useEffect(() => {
    if (loaded) onPageReady();
  }, [loaded, onPageReady]);

  useLayoutEffect(() => {
    if (active) {
      setAppBarHeader(listName ?? '');
      document.title = taskTitle ? `Notoli - ${taskTitle}` : 'Notoli';
    }
  }, [active, listName, taskTitle, setAppBarHeader]);

  async function save(field, value) {
    setSaveError(null);
    if (task[field] === value) return true;
    setSaving(true);
    try {
      setTask(await updateTask(taskId, { [field]: value }));
      return true;
    } catch (err) {
      if (err.status === 403) makeReadOnly();
      else if (err.status === 404) setUnavailable(err.status);
      else setSaveError({ field, message: err.message });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveDescription() {
    if (description === null) return;
    if (await save('description', description)) setDescription(null);
  }

  const author =
    board?.owner_details?.username === username
      ? board.owner_details
      : board?.collaborators_details?.find((member) => member.username === username);
  const saveMessage = saveError && (
    <Alert severity="error" onClose={() => setSaveError(null)}>
      {saveError.message}
    </Alert>
  );
  return (
    <Container component="main" maxWidth="sm" sx={{ pt: 0.5, pb: 2 }}>
      <Paper className={styles.paper} elevation={3}>
        {!loaded && <p role="status">Loading note…</p>}
        {unavailable && (
          <Alert severity="error">
            {unavailable === 403 ? 'You do not have access to this note.' : 'Note not found.'}
          </Alert>
        )}
        {refreshFailed && !unavailable && (
          <Alert severity={task ? 'warning' : 'error'}>
            Could not refresh this note. Retrying…
          </Alert>
        )}
        {task && !unavailable && (
          <>
            <TaskTitle text={task.text} writable={writable} saving={saving} save={save} />
            {!writable && <Alert severity="info">This note is read-only.</Alert>}
            <div className={styles.sectionHeading}>
              <h2>
                <SubjectOutlined /> Description
              </h2>
              <Button
                className={styles.details}
                aria-haspopup="dialog"
                aria-expanded={drawerOpen}
                endIcon={phone ? <KeyboardArrowUpRounded /> : <ChevronRightRounded />}
                onClick={() => {
                  refresh();
                  setDrawerOpen(true);
                }}
              >
                Details
              </Button>
            </div>
            <textarea
              aria-label="Description"
              rows={3}
              className={styles.description}
              placeholder={writable ? 'Add a description…' : 'No description.'}
              readOnly={!writable || saving}
              value={description ?? task.description}
              onChange={(event) => setDescription(event.target.value)}
              onBlur={saveDescription}
            />
            {!drawerOpen && saveMessage}
            {saveError?.field === 'description' && (
              <Button onClick={saveDescription}>Retry description</Button>
            )}
            <TaskActivity
              authorName={author?.display_name || username}
              taskId={taskId}
              active={active}
              updatedAt={task.updated_at}
              writable={writable}
              onUnavailable={setUnavailable}
              onWriteDenied={makeReadOnly}
            />
            <Drawer
              open={drawerOpen}
              anchor={phone ? 'bottom' : 'right'}
              onClose={() => setDrawerOpen(false)}
              slotProps={{
                paper: {
                  className: styles.drawer,
                  role: 'dialog',
                  'aria-modal': true,
                  'aria-label': 'Details',
                },
              }}
            >
              <header className={styles.drawerHeading}>
                <h2>Details</h2>
                <IconButton
                  color="inherit"
                  aria-label="Close details"
                  onClick={() => setDrawerOpen(false)}
                >
                  <CloseRounded />
                </IconButton>
              </header>
              <TaskProperties
                values={task}
                roster={roster}
                saving={saving || !writable}
                edit={save}
              />
              {drawerOpen && saveMessage}
              <TicketRecord task={task} boardName={board?.name} />
            </Drawer>
          </>
        )}
      </Paper>
    </Container>
  );
}
