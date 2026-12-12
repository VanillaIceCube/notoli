import { useCallback, useEffect, useRef, useState } from 'react';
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
import { useParams } from 'react-router';
import useSession from '../../hooks/authentication/useSession';
import { TaskProperties, TicketRecord } from '../../components/boards/TaskEditor';
import TaskActivity from '../../components/boards/TaskActivity';
import { fetchBoard, fetchTask, updateTask } from '../../services/boards/notoliApiClient';
import styles from './TaskPage.module.css';

export default function TaskPage({ active, onPageReady, setAppBarHeader }) {
  const { boardId, taskId } = useParams();
  const [task, setTask] = useState(null);
  const [board, setBoard] = useState(null);
  const { username } = useSession();
  const author = [board?.owner_details, ...(board?.collaborators_details ?? [])].find(
    (member) => member && member.username === username,
  );
  const [rosterError, setRosterError] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const phone = useMediaQuery('(max-width: 540px)');
  const [title, setTitle] = useState(null);
  const [description, setDescription] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [revision, setRevision] = useState(0);
  const [writable, setWritable] = useState(true);
  const writeVersionRef = useRef(0);
  const unavailable = useCallback((status) => {
    setTask(null);
    setDrawerOpen(false);
    setTitle(null);
    setDescription(null);
    setError(status === 403 ? 'You do not have access to this note.' : 'Note not found.');
  }, []);

  useEffect(() => {
    let live = true;
    let timer;
    async function refresh() {
      const version = writeVersionRef.current;
      try {
        const latest = await fetchTask(taskId, boardId);
        if (live && version === writeVersionRef.current) {
          setTask(latest);
          setError('');
        }
      } catch (err) {
        if (!live) return;
        if (err.status === 403 || err.status === 404) {
          unavailable(err.status);
        } else {
          setError('Could not refresh this note. Retrying…');
        }
      } finally {
        if (live) {
          setLoaded(true);
          timer = setTimeout(refresh, 4000);
        }
      }
    }
    void refresh();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [boardId, taskId, unavailable]);

  useEffect(() => {
    let live = true;
    fetchBoard(boardId).then(
      (value) => {
        if (live) {
          setBoard(value);
          setRosterError('');
        }
      },
      () => {
        if (live) {
          setBoard(null);
          setRosterError('Could not load the board members.');
        }
      },
    );
    return () => {
      live = false;
    };
  }, [boardId, drawerOpen]);

  useEffect(() => {
    if (loaded) onPageReady();
  }, [loaded, onPageReady]);
  useEffect(() => {
    if (active) {
      setAppBarHeader(board?.name ?? '');
      document.title = task ? `Notoli - ${task.text}` : 'Notoli';
    }
  }, [active, board?.name, task, setAppBarHeader]);

  async function save(field, value) {
    if (!writable || saving) return;
    setSaveError(null);
    const clearDraft = () => {
      if (field === 'text') setTitle(null);
      if (field === 'description') setDescription(null);
    };
    if (task[field] === value) {
      clearDraft();
      return;
    }
    setSaving(true);
    writeVersionRef.current++;
    try {
      const updated = await updateTask(taskId, { [field]: value });
      setTask((previous) => previous && { ...previous, ...updated });
      clearDraft();
      setRevision((current) => current + 1);
    } catch (err) {
      if (err.status === 403) {
        setWritable(false);
        setDescription(null);
        setDrawerOpen(false);
        setTitle(null);
      } else if (err.status === 404) unavailable(err.status);
      else setSaveError({ field, message: err.message || 'Could not save your change.' });
    } finally {
      writeVersionRef.current++;
      setSaving(false);
    }
  }

  const saveMessage = saveError && (
    <Alert severity="error" onClose={() => setSaveError(null)}>
      {saveError.message}
    </Alert>
  );
  return (
    <Container component="main" maxWidth="sm" sx={{ pt: 0.5, pb: 2 }}>
      <Paper className={styles.paper} elevation={3}>
        {!loaded && <p role="status">Loading note…</p>}
        {error && <Alert severity={task ? 'warning' : 'error'}>{error}</Alert>}
        {task && (
          <>
            {title === null ? (
              <header className={styles.header}>
                <Typography component="h1" variant="h4" align="center">
                  {task.text}
                </Typography>
                {writable && (
                  <IconButton
                    aria-label="Edit title"
                    color="inherit"
                    onClick={() => setTitle(task.text)}
                  >
                    <EditOutlined fontSize="small" />
                  </IconButton>
                )}
              </header>
            ) : (
              <form
                className={styles.titleForm}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (title.trim()) void save('text', title.trim());
                }}
              >
                <input
                  aria-label="Title"
                  maxLength={255}
                  required
                  autoFocus
                  value={title}
                  disabled={saving}
                  onChange={(event) => setTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape' && !saving) setTitle(null);
                  }}
                />
                <IconButton
                  aria-label="Cancel title edit"
                  disabled={saving}
                  onClick={() => setTitle(null)}
                >
                  <CloseRounded />
                </IconButton>
                <IconButton
                  aria-label="Save title"
                  type="submit"
                  disabled={saving || !title.trim()}
                >
                  <CheckRounded />
                </IconButton>
              </form>
            )}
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
                onClick={() => setDrawerOpen(true)}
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
              value={description ?? task.description ?? ''}
              onChange={(event) => setDescription(event.target.value)}
              onBlur={() => {
                if (description !== null) void save('description', description);
              }}
            />
            {!drawerOpen && saveMessage}
            {saveError?.field === 'description' && description !== null && writable && (
              <Button onClick={() => save('description', description)}>Retry description</Button>
            )}
            <TaskActivity
              authorName={author?.display_name || username}
              taskId={taskId}
              active={active}
              revision={revision}
              writable={writable}
              onUnavailable={unavailable}
              onWriteDenied={() => setWritable(false)}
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
                roster={{ members: board?.eligible_assignees ?? null, error: rosterError }}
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
