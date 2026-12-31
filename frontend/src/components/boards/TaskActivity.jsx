import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Collapse, IconButton, useMediaQuery } from '@mui/material';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import LayersOutlined from '@mui/icons-material/LayersOutlined';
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

function activityRows(events, group) {
  const rows = [];
  for (const event of events) {
    if (event.kind !== 'change') {
      rows.push({ key: event.id, event, details: [] });
      continue;
    }
    const details = Object.keys(event.changes).map((field, index) => ({
      field,
      event,
      firstInSave: index === 0,
    }));
    if (!group) {
      for (const detail of details) {
        rows.push({ key: event.id + detail.field, event, details: [detail] });
      }
      continue;
    }

    const row = rows.at(-1);
    const first = row?.event;
    // In Field changes, a missing predecessor means a comment interrupted the edits.
    const consecutive = event.previous_id === undefined || event.previous_id === row?.latest?.id;
    if (
      first?.kind === 'change' &&
      consecutive &&
      event.actor != null &&
      first.actor === event.actor &&
      first.source === event.source &&
      Date.parse(event.created_at) - Date.parse(first.created_at) <= 5 * 60 * 1000
    ) {
      row.details.push(...details);
      row.latest = event;
    } else {
      rows.push({ key: event.id, event, latest: event, details });
    }
  }
  return rows;
}

function EventTime({ event }) {
  const date = new Date(event.created_at);
  const today = date.toDateString() === new Date().toDateString();
  const fullDate = timestamp.format(date);
  return (
    <time dateTime={event.created_at} title={fullDate} aria-label={fullDate}>
      {!today && <span>{day.format(date)} · </span>}
      {time.format(date)}
    </time>
  );
}

function FieldChange({ detail, grouped, multipleSaves }) {
  const { field, event, firstInSave } = detail;
  const { from, to } = event.changes[field];
  const longText = field === 'text' || field === 'description';
  const label = fields[field].label;
  return (
    <div className={styles.detail}>
      {grouped && (
        <span className={styles.fieldIcon} aria-hidden="true">
          {describeEvent(event, field).icon}
        </span>
      )}
      <div className={longText ? styles.textDetail : styles.transition}>
        {grouped && <strong className={styles.fieldLabel}>{label}</strong>}
        {!longText && (
          <div className={styles.fieldChange}>
            <span>{valueText(field, from)}</span>
            <ArrowForwardRounded fontSize="inherit" titleAccess="changed to" />
            <strong>{valueText(field, to)}</strong>
          </div>
        )}
        {multipleSaves && firstInSave && <EventTime event={event} />}
        {longText && (
          <dl className={styles.textChange} aria-label={label}>
            <dt>Was</dt>
            <dd>{from || '—'}</dd>
            <dt>Now</dt>
            <dd>{to || '—'}</dd>
          </dl>
        )}
      </div>
    </div>
  );
}

function ActivityEntry({ row, commentsOnly, expanded, onToggle, reduceMotion }) {
  const { event, latest, details } = row;
  const comment = event.kind === 'comment';
  const grouped = details.length > 1;
  const multipleSaves = latest && latest !== event;
  const actor = event.actor_name;
  const source = sources[event.source];
  const { action, short, compact, icon } = grouped
    ? {
        action: `made ${details.length} changes`,
        short: `· ${details.length} changes`,
        icon: <LayersOutlined />,
      }
    : describeEvent(event, details[0]?.field);
  const Header = onToggle ? 'button' : 'div';
  const content = (
    <>
      {source && <span className={styles.source}>{source}</span>}
      {comment && <p>{event.body}</p>}
      {details.map((detail) => (
        <FieldChange
          key={detail.event.id + detail.field}
          detail={detail}
          grouped={grouped}
          multipleSaves={multipleSaves}
        />
      ))}
    </>
  );
  return (
    <li className={styles.entry}>
      <span className={comment ? styles.avatar : styles.mark} aria-hidden="true">
        {comment ? initials(actor) : icon}
      </span>
      <div className={comment ? styles.bubble : styles.action}>
        <Header
          className={styles.byline}
          onClick={onToggle}
          aria-expanded={onToggle ? expanded : undefined}
        >
          <span className={styles.author}>
            <strong title={actor}>{actor}</strong>{' '}
            {!commentsOnly &&
              (onToggle && compact ? (
                compact
              ) : (
                <>
                  <span className={styles.full}>{action}</span>
                  <span className={styles.short}>{short ?? action}</span>
                </>
              ))}
          </span>
          {onToggle && <ChevronRightRounded />}
          <EventTime event={latest ?? event} />
        </Header>
        {onToggle ? (
          <Collapse
            className={styles.slide}
            in={expanded}
            timeout={reduceMotion ? 0 : 220}
            inert={!expanded}
            unmountOnExit
          >
            {content}
          </Collapse>
        ) : (
          content
        )}
      </div>
    </li>
  );
}

function Timeline({ rows, kind, compact, expanded, onToggle }) {
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  if (!rows) return <RequestStatus>Loading activity…</RequestStatus>;
  if (!rows.length)
    return <p>{kind === 'comments' ? 'No comments yet.' : 'No recorded activity yet.'}</p>;
  return (
    <ol className={styles.timeline} aria-label="Chronological activity">
      {rows.map((row) => {
        const collapsible = compact && row.details.length > 0;
        return (
          <ActivityEntry
            key={row.key}
            row={row}
            commentsOnly={kind === 'comments'}
            reduceMotion={reduceMotion}
            expanded={!collapsible || expanded.includes(row.key)}
            onToggle={collapsible ? () => onToggle(row.key) : undefined}
          />
        );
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
  settings,
  authorName,
  taskId,
  active,
  updatedAt,
  writable,
  onWriteDenied,
  onUnavailable,
}) {
  const [kind, setKind] = useState(settings.activity_default_filter);
  const [expanded, setExpanded] = useState([]);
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

  const compact = settings.compact_actions;
  const rows = events && activityRows(events, compact && settings.group_field_changes);

  function toggle(key) {
    setExpanded((current) =>
      current.includes(key) ? current.filter((id) => id !== key) : [...current, key],
    );
  }

  function filter(nextKind) {
    setExpanded([]);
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
          <HistoryOutlined fontSize="small" />
          Activity log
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
      <Timeline rows={rows} kind={kind} compact={compact} expanded={expanded} onToggle={toggle} />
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
