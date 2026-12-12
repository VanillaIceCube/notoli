import { useEffect, useRef, useState } from 'react';
import { Alert, Button, IconButton } from '@mui/material';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import PersonOutlineRounded from '@mui/icons-material/PersonOutlineRounded';
import OutlinedFlag from '@mui/icons-material/OutlinedFlag';
import PendingOutlined from '@mui/icons-material/PendingOutlined';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import HighlightOffRounded from '@mui/icons-material/HighlightOffRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import AddCircleOutlineRounded from '@mui/icons-material/AddCircleOutlineRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import SendOutlined from '@mui/icons-material/SendOutlined';
import { isClosed, statusLabel } from '../../utils/taskStatus';
import { fetchTaskActivity, postTaskComment } from '../../services/boards/notoliApiClient';
import styles from './TaskActivity.module.css';

const labels = {
  text: 'Title',
  description: 'Description',
  status: 'Status',
  priority: 'Priority',
  due_date: 'Due date',
  assignee: 'Assignee',
  list: 'List',
};
const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function mergeEvents(current, incoming) {
  const byId = new Map(current.map((event) => [event.id, event]));
  for (const event of incoming) byId.set(event.id, event);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

const time = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
const day = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const dueDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
const fieldIcons = {
  assignee: PersonOutlineRounded,
  priority: OutlinedFlag,
  status: PendingOutlined,
  due_date: CalendarTodayOutlined,
};

function valueText(field, value) {
  if (field === 'status') return statusLabel(value);
  if (field === 'due_date')
    return value ? dueDate.format(new Date(value + 'T00:00:00Z')) : 'No date';
  if (field === 'assignee') return value?.name || 'Unassigned';
  if (field === 'priority') return value || 'No priority';
  return value?.name ?? (value || '—');
}

function describeEvent(event, field) {
  if (event.kind === 'comment') return { action: 'commented' };
  if (event.kind === 'created')
    return {
      action: 'created this note',
      short: 'created note',
      icon: <AddCircleOutlineRounded />,
    };
  if (field === 'status') {
    const { from, to } = event.changes.status;
    if (isClosed(to)) {
      const icon = to === 'Cancelled' ? <HighlightOffRounded /> : <CheckCircleOutlineRounded />;
      if (!isClosed(from)) return { action: 'closed this ticket', short: 'closed', icon };
      return { action: 'changed the status', short: 'edited status', icon };
    }
    if (isClosed(from))
      return { action: 'reopened this ticket', short: 'reopened', icon: <ReplayRounded /> };
  }
  const FieldIcon = fieldIcons[field] ?? EditOutlined;
  const label = (labels[field] ?? field).toLowerCase();
  return {
    action: 'changed the ' + label,
    short: 'edited ' + label,
    icon: <FieldIcon />,
  };
}

function initials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase();
}

function ActivityEntry({ event, field }) {
  const comment = event.kind === 'comment';
  const { action, short, icon } = describeEvent(event, field);
  const actor = event.actor_name || 'Notoli';
  const date = new Date(event.created_at);
  const today = date.toDateString() === new Date().toDateString();
  const values = event.changes?.[field];
  const source =
    event.source === 'mcp' ? 'via MCP' : event.source === 'system' ? 'automatically' : '';
  const compact = field && action.startsWith('changed') ? '· ' + labels[field] : short;
  return (
    <li className={styles.entry}>
      <span className={comment ? styles.avatar : styles.mark} aria-hidden="true">
        {comment ? initials(actor) : icon}
      </span>
      <div className={comment ? styles.comment : styles.change}>
        <div className={styles.byline}>
          <span className={styles.author}>
            <strong title={actor}>{actor}</strong>{' '}
            {short ? (
              <>
                <span className={styles.full}>{action}</span>
                <span className={styles.short}>{short}</span>
                <span className={styles.compact}>{compact}</span>
              </>
            ) : (
              <span>{action}</span>
            )}
          </span>
          <time
            dateTime={event.created_at}
            title={timestamp.format(date)}
            aria-label={timestamp.format(date)}
          >
            {!today && <span>{day.format(date)} · </span>}
            {time.format(date)}
          </time>
        </div>
        {source && <span className={styles.source}>{source}</span>}
        {comment && <p>{event.body}</p>}
        {values &&
          (field === 'text' || field === 'description' ? (
            <dl className={styles.textChange}>
              <div>
                <dt>Previous</dt>
                <dd>{valueText(field, values.from)}</dd>
              </div>
              <div>
                <dt>New</dt>
                <dd>{valueText(field, values.to)}</dd>
              </div>
            </dl>
          ) : (
            <div
              className={styles.fieldChange}
              data-boxed={Object.hasOwn(fieldIcons, field) || undefined}
            >
              <span>{valueText(field, values.from)}</span>
              <ArrowForwardRounded fontSize="inherit" titleAccess="changed to" />
              <strong>{valueText(field, values.to)}</strong>
            </div>
          ))}
      </div>
    </li>
  );
}

function Timeline({ taskId, kind, active, revision, posted, onUnavailable }) {
  const [events, setEvents] = useState([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  // A locally posted comment can arrive before unseen changes from another writer.
  // Only an ordered server page may advance the polling cursor past those changes.
  const cursorRef = useRef(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    let timer;
    async function sync() {
      let delay = 3500;
      try {
        const initial = cursorRef.current === null;
        const options = initial ? { kind } : { kind, after: cursorRef.current };
        const { results, has_more: more } = await fetchTaskActivity(taskId, options);
        if (!live) return;
        if (initial) setHasOlder(more);
        else if (more) delay = 0;
        cursorRef.current = results.at(-1)?.id ?? cursorRef.current ?? 0;
        if (results.length) setEvents((current) => mergeEvents(current, results));
        setError('');
        setReady(true);
      } catch (err) {
        if (!live) return;
        if (err.status === 403 || err.status === 404) {
          onUnavailable(err.status);
          return;
        }
        setError('Could not load activity. Retrying…');
      } finally {
        if (live) timer = setTimeout(sync, delay);
      }
    }
    void sync();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [taskId, kind, active, revision, onUnavailable]);

  async function loadOlder() {
    setLoadingOlder(true);
    try {
      const page = await fetchTaskActivity(taskId, { kind, before: events[0].id });
      setEvents((current) => mergeEvents(current, page.results));
      setHasOlder(page.has_more);
      setError('');
    } catch (err) {
      if (err.status === 403 || err.status === 404) onUnavailable(err.status);
      setError('Could not load earlier activity. Try again.');
    } finally {
      setLoadingOlder(false);
    }
  }
  const visible = posted.length && kind !== 'history' ? mergeEvents(events, posted) : events;
  return (
    <>
      {error && <Alert severity="warning">{error}</Alert>}
      {hasOlder && (
        <Button onClick={loadOlder} disabled={loadingOlder}>
          Load earlier activity
        </Button>
      )}
      {visible.length ? (
        <ol className={styles.timeline} aria-label="Chronological activity">
          {visible.map((event) =>
            event.kind === 'change' ? (
              Object.keys(event.changes).map((field) => (
                <ActivityEntry key={event.id + field} event={event} field={field} />
              ))
            ) : (
              <ActivityEntry key={event.id} event={event} />
            ),
          )}
        </ol>
      ) : (
        <p>
          {ready
            ? kind === 'comments'
              ? 'No comments yet.'
              : 'No recorded activity yet.'
            : 'Loading activity…'}
        </p>
      )}
    </>
  );
}

export default function TaskActivity({
  authorName,
  taskId,
  active,
  revision,
  writable,
  onWriteDenied,
  onUnavailable,
}) {
  const [kind, setKind] = useState('all');
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [posted, setPosted] = useState([]);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || posting) return;
    setPosting(true);
    try {
      const comment = await postTaskComment(taskId, body);
      setPosted((current) => [...current, comment]);
      setDraft('');
      if (kind === 'history') setKind('all');
      setError('');
    } catch (err) {
      setError(err.message);
      if (err.status === 403) onWriteDenied();
      if (err.status === 404) onUnavailable(err.status);
    } finally {
      setPosting(false);
    }
  }
  return (
    <section id="note-activity" className={styles.activity}>
      <header>
        <h2>
          <HistoryOutlined fontSize="small" /> Activity log
        </h2>
        <select value={kind} aria-label="Filter activity" onChange={(e) => setKind(e.target.value)}>
          <option value="all">All activity</option>
          <option value="comments">Comments</option>
          <option value="history">Field changes</option>
        </select>
      </header>
      <Timeline
        key={kind}
        taskId={taskId}
        kind={kind}
        active={active}
        revision={revision}
        posted={posted}
        onUnavailable={onUnavailable}
      />
      {error && <Alert severity="error">{error}</Alert>}
      {writable && (
        <form className={styles.composer} onSubmit={submit}>
          <span className={styles.avatar} aria-hidden="true">
            {initials(authorName || 'You')}
          </span>
          <div className={styles.commentBox}>
            <textarea
              rows={3}
              maxLength={2000}
              aria-label="Add a comment"
              placeholder="Write a comment…"
              value={draft}
              disabled={posting}
              onChange={(e) => setDraft(e.target.value)}
            />
            <IconButton
              disableRipple
              type="submit"
              aria-label="Post comment"
              className={styles.send}
              disabled={posting || !draft.trim()}
            >
              <SendOutlined fontSize="inherit" />
            </IconButton>
          </div>
        </form>
      )}
    </section>
  );
}
