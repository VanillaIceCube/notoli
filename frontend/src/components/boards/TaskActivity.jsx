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
import Add from '@mui/icons-material/Add';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import SendOutlined from '@mui/icons-material/SendOutlined';
import { isClosed, statusLabel } from '../../utils/taskStatus';
import { fetchTaskActivity, postTaskComment } from '../../services/boards/notoliApiClient';
import RequestStatus from '../app-core/RequestStatus';
import styles from './TaskActivity.module.css';

const fields = {
  text: { label: 'Title', icon: EditOutlined },
  description: { label: 'Description', icon: EditOutlined },
  status: { label: 'Status', icon: PendingOutlined },
  priority: { label: 'Priority', icon: OutlinedFlag },
  due_date: { label: 'Due date', icon: CalendarTodayOutlined },
  assignee: { label: 'Assignee', icon: PersonOutlineRounded },
  list: { label: 'List', icon: EditOutlined },
};
const sources = { mcp: 'via MCP', system: 'automatically' };
const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const time = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
const day = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const dueDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

function mergeEvents(current, incoming) {
  if (!current) return incoming;
  const byId = new Map(current.map((event) => [event.id, event]));
  for (const event of incoming) byId.set(event.id, event);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

function valueText(field, value) {
  if (field === 'status') return statusLabel(value);
  if (field === 'due_date') return value ? dueDate.format(new Date(value)) : 'No date';
  if (field === 'assignee') return value?.name || 'Unassigned';
  if (field === 'priority') return value || '-';
  return value?.name ?? '—';
}

function describeEvent(event, field) {
  if (event.kind === 'comment') return { action: 'commented' };
  if (event.kind === 'created') {
    return {
      action: 'created this note',
      short: 'created note',
      icon: <Add />,
    };
  }
  const { label, icon: Icon } = fields[field];
  let icon = <Icon />;
  if (field === 'status') {
    const { from, to } = event.changes.status;
    if (isClosed(to)) {
      icon = to === 'Cancelled' ? <HighlightOffRounded /> : <CheckCircleOutlineRounded />;
      if (!isClosed(from)) return { action: 'closed this ticket', short: 'closed', icon };
    } else if (isClosed(from)) {
      return { action: 'reopened this ticket', short: 'reopened', icon: <ReplayRounded /> };
    }
  }
  return {
    action: 'changed the ' + label.toLowerCase(),
    short: 'edited ' + label.toLowerCase(),
    compact: '· ' + label,
    icon,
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

function FieldChange({ field, change }) {
  const { from, to } = change;
  if (field === 'text' || field === 'description') {
    return (
      <dl className={styles.textChange}>
        <dt>Previous</dt>
        <dd>{from || '—'}</dd>
        <dt>New</dt>
        <dd>{to || '—'}</dd>
      </dl>
    );
  }
  return (
    <div className={styles.fieldChange}>
      <span>{valueText(field, from)}</span>
      <ArrowForwardRounded fontSize="inherit" titleAccess="changed to" />
      <strong>{valueText(field, to)}</strong>
    </div>
  );
}

function ActivityEntry({ event, field }) {
  const comment = event.kind === 'comment';
  const { action, short, compact = short, icon } = describeEvent(event, field);
  const actor = event.actor_name;
  const date = new Date(event.created_at);
  const today = date.toDateString() === new Date().toDateString();
  const source = sources[event.source];
  const fullDate = timestamp.format(date);
  return (
    <li className={styles.entry}>
      <span className={comment ? styles.avatar : styles.mark} aria-hidden="true">
        {comment ? initials(actor) : icon}
      </span>
      <div className={styles.entryBody}>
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
          <time dateTime={event.created_at} title={fullDate} aria-label={fullDate}>
            {!today && <span>{day.format(date)} · </span>}
            {time.format(date)}
          </time>
        </div>
        {source && <span className={styles.source}>{source}</span>}
        {comment && <p>{event.body}</p>}
        {field && <FieldChange field={field} change={event.changes[field]} />}
      </div>
    </li>
  );
}

function Timeline({ events, kind }) {
  if (!events) return <RequestStatus>Loading activity…</RequestStatus>;
  if (!events.length)
    return <p>{kind === 'comments' ? 'No comments yet.' : 'No recorded activity yet.'}</p>;
  return (
    <ol className={styles.timeline} aria-label="Chronological activity">
      {events.map((event) => {
        if (event.kind !== 'change') return <ActivityEntry key={event.id} event={event} />;
        return Object.keys(event.changes).map((field) => (
          <ActivityEntry key={event.id + field} event={event} field={field} />
        ));
      })}
    </ol>
  );
}

export function DraftError({ children, disabled }) {
  return (
    <div className={styles.draftError}>
      <ErrorOutlineRounded fontSize="inherit" />
      <span role="alert">{children}</span>
      <Button
        type="submit"
        color="inherit"
        size="small"
        startIcon={<ReplayRounded />}
        disabled={disabled}
      >
        Retry
      </Button>
    </div>
  );
}

export default function TaskActivity({
  authorName,
  taskId,
  active,
  updatedAt,
  writable,
  onWriteDenied,
  onUnavailable,
}) {
  const [kind, setKind] = useState('all');
  const [events, setEvents] = useState(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState('');
  const busy = posting || loadingOlder;
  // Only server pages advance the cursor. A posted comment can arrive ahead of other edits.
  const cursorRef = useRef(null);

  function filter(nextKind) {
    setKind(nextKind);
    setEvents(null);
    setHasOlder(false);
    setError('');
    cursorRef.current = null;
  }

  useEffect(() => {
    if (!active) return;
    let live = true;
    let timer;
    async function sync() {
      let delay = 3500;
      try {
        const after = cursorRef.current;
        const options = after === null ? { kind } : { kind, after };
        const { results, has_more: more } = await fetchTaskActivity(taskId, options);
        if (!live) return;
        if (after === null) setHasOlder(more);
        else if (more) delay = 0;
        cursorRef.current = results.at(-1)?.id ?? after ?? 0;
        if (after === null || results.length) {
          setEvents((current) => mergeEvents(current, results));
        }
        setError('');
      } catch (err) {
        if (!live) return;
        if (err.status === 403 || err.status === 404) {
          onUnavailable(err.status);
          return;
        }
        setError('Could not load activity. Retrying…');
      }
      timer = setTimeout(sync, delay);
    }
    void sync();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [taskId, kind, active, updatedAt, onUnavailable]);

  async function loadOlder() {
    setLoadingOlder(true);
    try {
      const page = await fetchTaskActivity(taskId, { kind, before: events[0].id });
      setEvents((current) => [...page.results, ...current]);
      setHasOlder(page.has_more);
      setError('');
    } catch (err) {
      if (err.status === 403 || err.status === 404) onUnavailable(err.status);
      setError('Could not load earlier activity. Try again.');
    } finally {
      setLoadingOlder(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setPosting(true);
    setPostError('');
    try {
      const comment = await postTaskComment(taskId, draft.trim());
      if (kind === 'history') filter('all');
      setEvents((current) => mergeEvents(current, [comment]));
      setDraft('');
    } catch (err) {
      setPostError(
        err.status >= 500 || err instanceof TypeError ? 'Couldn’t post comment.' : err.message,
      );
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
        <select
          value={kind}
          aria-label="Filter activity"
          disabled={busy}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="all">All activity</option>
          <option value="comments">Comments</option>
          <option value="history">Field changes</option>
        </select>
      </header>
      {error && <Alert severity="warning">{error}</Alert>}
      {hasOlder && (
        <Button onClick={loadOlder} disabled={busy}>
          Load earlier activity
        </Button>
      )}
      <Timeline events={events} kind={kind} />
      {!writable && postError && <Alert severity="error">{postError}</Alert>}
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
              aria-invalid={Boolean(postError)}
              placeholder="Write a comment…"
              value={draft}
              disabled={posting}
              onChange={(e) => setDraft(e.target.value)}
            />
            {!postError && (
              <IconButton
                disableRipple
                type="submit"
                aria-label="Post comment"
                className={styles.send}
                disabled={busy || !draft.trim()}
              >
                <SendOutlined fontSize="inherit" />
              </IconButton>
            )}
          </div>
          {postError && <DraftError disabled={busy || !draft.trim()}>{postError}</DraftError>}
        </form>
      )}
    </section>
  );
}
