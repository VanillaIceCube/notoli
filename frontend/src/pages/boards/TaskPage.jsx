import { useEffect, useLayoutEffect, useState } from 'react';
import { Alert, Button, Container, Drawer, IconButton, Paper, useMediaQuery } from '@mui/material';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import CloseRounded from '@mui/icons-material/CloseRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import SubjectOutlined from '@mui/icons-material/SubjectOutlined';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import KeyboardArrowUpRounded from '@mui/icons-material/KeyboardArrowUpRounded';
import { Navigate, useParams, useSearchParams } from 'react-router';
import { taskEditConflict, taskUpdateConflict } from '../../utils/taskStatus';
import { taskReturnPath } from '../../utils/navigation';
import useTaskSettings from '../../hooks/boards/useTaskSettings';
import useSession from '../../hooks/authentication/useSession';
import useBoardDetails from '../../hooks/boards/useBoardDetails';
import { TaskProperties, TicketRecord } from '../../components/boards/TaskEditor';
import BoardPageShell, { NotebookHeader } from '../../components/boards/BoardPageShell';
import TaskActivity, { DraftError } from '../../components/boards/TaskActivity';
import { fetchTask, updateTask } from '../../services/boards/notoliApiClient';
import styles from './TaskPage.module.css';

function TaskTitle({ task, draft, setDraft, writable, saving, save, onCancel, error }) {
  if (!writable || draft === null) {
    return (
      <NotebookHeader title={task.text}>
        {writable && (
          <IconButton
            aria-label="Edit title"
            color="inherit"
            onClick={() => setDraft({ value: task.text, revision: task.updated_at })}
          >
            <EditOutlined fontSize="small" />
          </IconButton>
        )}
      </NotebookHeader>
    );
  }

  function cancel() {
    setDraft(null);
    onCancel();
  }

  async function submit(event) {
    event.preventDefault();
    if (draft.conflict) return;
    if (await save('text', draft.value.trim(), draft.revision)) setDraft(null);
  }

  return (
    <form className={styles.titleForm} onSubmit={submit}>
      <input
        aria-label="Title"
        aria-invalid={Boolean(error || draft.conflict)}
        maxLength={255}
        required
        autoFocus
        value={draft.value}
        readOnly={Boolean(draft.conflict)}
        disabled={saving}
        onChange={(event) => setDraft({ ...draft, value: event.target.value })}
        onKeyDown={(event) => {
          if (event.key === 'Escape') cancel();
        }}
      />
      <IconButton aria-label="Cancel title edit" disabled={saving} onClick={cancel}>
        <CloseRounded />
      </IconButton>
      {draft.conflict ? (
        <Alert severity="error" className={styles.titleConflict}>
          {taskEditConflict}
        </Alert>
      ) : error ? (
        <DraftError disabled={saving || !draft.value.trim()}>{error}</DraftError>
      ) : (
        <IconButton aria-label="Save title" type="submit" disabled={saving || !draft.value.trim()}>
          <CheckRounded />
        </IconButton>
      )}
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

  if (!settings)
    return (
      <BoardPageShell
        title="Note"
        loading
        loadingLabel="Loading note…"
        loadingIcon={<DescriptionOutlined fontSize="small" />}
      />
    );
  if (disabled) {
    return <Navigate replace to={taskReturnPath(boardId, listId)} />;
  }
  return <TaskNote settings={settings} {...page} listId={listId} />;
}

function TaskNote({ settings, active, onPageReady, setAppBarHeader, listId, paperRef }) {
  const { boardId, taskId } = useParams();
  const { username } = useSession();
  const { board, roster, refresh } = useBoardDetails(boardId);
  const phone = useMediaQuery('(max-width: 540px)');
  const [task, setTask] = useState(null);
  const [unavailable, setUnavailable] = useState(null);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [refreshNow, setRefreshNow] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [titleDraft, setTitleDraft] = useState(null);
  const [description, setDescription] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [writable, setWritable] = useState(true);
  const taskTitle = unavailable ? null : task?.text;
  const listName = String(task?.list) === listId ? task.list_name : undefined;
  const loaded = Boolean(task || unavailable || refreshFailed);

  function makeReadOnly() {
    setWritable(false);
    setDrawerOpen(false);
    setDescription(null);
    setTitleDraft(null);
    setSaveError(null);
  }

  useEffect(() => {
    // Hold the revision shown in the open property picker until a save or conflict.
    if (saving || unavailable || (drawerOpen && !refreshNow)) return;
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
      if (refreshNow) setRefreshNow(false);
      else timer = setTimeout(loadTask, 4000);
    }
    if (loaded && !refreshNow) timer = setTimeout(loadTask, 4000);
    else loadTask();
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [boardId, taskId, loaded, saving, unavailable, refreshNow, drawerOpen]);

  useEffect(() => {
    if (loaded) onPageReady();
  }, [loaded, onPageReady]);

  useLayoutEffect(() => {
    if (active) {
      setAppBarHeader(listName ?? '');
      document.title = taskTitle ? `Notoli - ${taskTitle}` : 'Notoli';
    }
  }, [active, listName, taskTitle, setAppBarHeader]);

  async function save(field, value, revision = task.updated_at) {
    setSaveError(null);
    if (task[field] === value) return true;
    setSaving(true);
    try {
      setTask(await updateTask(taskId, { [field]: value }, revision));
      return true;
    } catch (err) {
      if (err.status === 403) makeReadOnly();
      else if (err.status === 404) setUnavailable(err.status);
      else if (err.status === 409) {
        // Refresh the backing note without changing either open draft's revision.
        if (field === 'text') setTitleDraft((draft) => draft && { ...draft, conflict: true });
        else if (field === 'description')
          setDescription((draft) => draft && { ...draft, conflict: true });
        else setSaveError({ field, message: taskUpdateConflict });
        setRefreshNow(true);
      } else {
        const failedTitle = field === 'text' && (err.status >= 500 || err instanceof TypeError);
        setSaveError({ field, message: failedTitle ? 'Couldn’t save title.' : err.message });
      }
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveDescription() {
    if (!description || description.conflict) return;
    if (await save('description', description.value, description.revision)) setDescription(null);
  }

  if (!loaded)
    return (
      <BoardPageShell
        title="Note"
        loading
        loadingLabel="Loading note…"
        loadingIcon={<DescriptionOutlined fontSize="small" />}
      />
    );
  if (unavailable) {
    return (
      <BoardPageShell
        title="Note"
        paperRef={paperRef}
        backToBoard={`/board/${boardId}`}
        error={unavailable === 403 ? 'You do not have access to this note.' : 'Note not found.'}
      />
    );
  }

  const author =
    board?.owner_details?.username === username
      ? board.owner_details
      : board?.collaborators_details?.find((member) => member.username === username);
  const titleError = saveError?.field === 'text' ? saveError.message : null;
  const saveMessage = saveError && !titleError && (
    <Alert severity="error" className={styles.saveMessage} onClose={() => setSaveError(null)}>
      {saveError.message}
    </Alert>
  );
  return (
    <Container component="main" maxWidth="sm" sx={{ px: { xs: 1.25, sm: 3 }, pb: 2 }}>
      <Paper ref={paperRef} className={styles.paper} variant="notebook">
        {refreshFailed && (
          <Alert severity={task ? 'warning' : 'error'}>
            Could not refresh this note. Retrying…
          </Alert>
        )}
        {task && (
          <>
            <TaskTitle
              task={task}
              draft={titleDraft}
              setDraft={setTitleDraft}
              writable={writable}
              saving={saving}
              save={save}
              error={titleError}
              onCancel={() => {
                if (titleError) setSaveError(null);
              }}
            />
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
              readOnly={!writable || saving || Boolean(description?.conflict)}
              aria-invalid={Boolean(description?.conflict)}
              value={description?.value ?? task.description}
              onChange={(event) =>
                setDescription({
                  value: event.target.value,
                  revision: description?.revision ?? task.updated_at,
                })
              }
              onBlur={saveDescription}
            />
            {description?.conflict && (
              <Alert severity="error" className={styles.descriptionConflict}>
                {taskEditConflict}
                <Button color="inherit" onClick={() => setDescription(null)}>
                  Close draft
                </Button>
              </Alert>
            )}
            {!drawerOpen && saveMessage}
            {saveError?.field === 'description' && (
              <Button onClick={saveDescription}>Retry description</Button>
            )}
            <TaskActivity
              key={taskId}
              settings={settings}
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
