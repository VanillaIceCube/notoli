import { useEffect, useId, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormLabel,
  IconButton,
  MenuItem,
  OutlinedInput,
  Select,
  useMediaQuery,
} from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import Calendar from '../app-core/Calendar';
import styles from './TaskDetailsDialog.module.css';

const defaults = {
  text: '',
  description: '',
  status: 'Not Started',
  assignee: null,
  priority: null,
  due_date: null,
};
const statuses = ['Not Started', 'In Progress', 'Complete'];
const priorities = ['Low', 'Medium', 'High'];
const recordDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

function formatRecordDate(value) {
  return value ? <time dateTime={value}>{recordDate.format(new Date(value))}</time> : null;
}

function RecordField({ label, children }) {
  const id = useId();
  return (
    <div>
      <dt id={id}>{label}</dt>
      <dd aria-labelledby={id}>{children ?? '-'}</dd>
    </div>
  );
}

function TicketRecord({ task, boardName, listName }) {
  const [expanded, setExpanded] = useState(false);
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const id = useId();
  const lists = task.lists
    ? task.lists.map((list) => list.name).join(', ') || 'No lists'
    : listName;
  return (
    <section className={styles.record}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
      >
        <AssignmentOutlined fontSize="small" /> Ticket Record
        <ExpandMoreRounded className={styles.chevron} />
      </button>
      <div id={id} aria-hidden={!expanded}>
        <Collapse in={expanded} timeout={reduceMotion ? 0 : 220} unmountOnExit>
          <dl className={styles.facts}>
            <RecordField label="Ticket ID">{task.id}</RecordField>
            <RecordField label="Board">{boardName || task.board}</RecordField>
            <RecordField label="Lists">{lists}</RecordField>
            <RecordField label="Created by">{task.created_by_name}</RecordField>
            <RecordField label="Created at">{formatRecordDate(task.created_at)}</RecordField>
            <RecordField label="Updated by">{task.updated_by_name}</RecordField>
            <RecordField label="Updated at">{formatRecordDate(task.updated_at)}</RecordField>
            <RecordField label="Closed by">{task.completed_by_name}</RecordField>
            <RecordField label="Closed at">{formatRecordDate(task.completed_at)}</RecordField>
          </dl>
        </Collapse>
      </div>
    </section>
  );
}

function Field({ label, children, required, disabled, ...props }) {
  const id = useId();
  return (
    <FormControl
      className={styles.field}
      size="small"
      fullWidth
      required={required}
      disabled={disabled}
    >
      <FormLabel id={id + '-label'} htmlFor={id}>
        {label}
      </FormLabel>
      {children ? (
        <Select id={id} labelId={id + '-label'} displayEmpty {...props}>
          {children}
        </Select>
      ) : (
        <OutlinedInput id={id} {...props} />
      )}
    </FormControl>
  );
}

function changedFields(snapshot, saved) {
  const changes = {};
  for (const [field, draftValue] of Object.entries(snapshot)) {
    const value = field === 'text' ? draftValue.trim() : draftValue;
    if (field === 'text' && !value) throw new Error('Enter a title.');
    if (value !== (saved[field] ?? defaults[field])) changes[field] = value;
  }
  return changes;
}

export default function TaskDetailsDialog({ task, boardName, listName, roster, onSave, onClose }) {
  const isNew = !task.id;
  const titleId = useId();
  const formId = useId();
  const [draft, setDraft] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const isCreating = isNew && saving;
  const confirmedRef = useRef(task);
  const pendingSaveRef = useRef(null);
  const values = { ...defaults, ...task, ...draft };

  useEffect(() => {
    confirmedRef.current = task;
  }, [task]);

  function save(snapshot) {
    if (!Object.keys(snapshot).length) return pendingSaveRef.current ?? true;
    setSaving(true);
    // A blur, a selection, and a close can arrive before the first PATCH returns.
    const request = (pendingSaveRef.current ?? Promise.resolve()).then(async () => {
      try {
        const changes = changedFields(snapshot, confirmedRef.current);
        if (Object.keys(changes).length) confirmedRef.current = await onSave(changes);
        setDraft((current) => {
          const next = { ...current };
          for (const field of Object.keys(snapshot)) {
            if (next[field] === snapshot[field]) delete next[field];
          }
          return next;
        });
        setError('');
        return true;
      } catch (err) {
        setError(err.message);
        return false;
      }
    });
    pendingSaveRef.current = request;
    request.then(() => {
      if (pendingSaveRef.current === request) {
        pendingSaveRef.current = null;
        setSaving(false);
      }
    });
    return request;
  }

  function edit(field, value, saveNow = false) {
    const next = { ...draft, [field]: value };
    setDraft(next);
    if (!isNew && saveNow) void save(next);
  }

  async function close() {
    if (isCreating) return;
    if (isNew || (await save(draft))) onClose();
  }

  async function submit(event) {
    event.preventDefault();
    if (!isNew || saving) return;
    setSaving(true);
    try {
      await onSave(changedFields({ ...draft, text: values.text }, defaults));
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function finishText() {
    if (!isNew) void save(draft);
  }

  return (
    <Dialog
      open
      maxWidth={false}
      aria-labelledby={titleId}
      onClose={close}
      slotProps={{ paper: { className: styles.paper }, backdrop: { className: styles.scrim } }}
    >
      <header className={styles.header}>
        <DialogTitle className={styles.title} id={titleId}>
          {isNew ? 'New task' : 'Task details'}
        </DialogTitle>
        <span className={styles.feedback} role="status">
          {saving ? 'Saving…' : ''}
        </span>
        <IconButton
          className={styles.close}
          aria-label="Close"
          onClick={close}
          disabled={isCreating}
        >
          <CloseRounded fontSize="small" />
        </IconButton>
      </header>
      <DialogContent className={styles.content}>
        <form id={formId} onSubmit={submit}>
          <div className={styles.row}>
            <Field
              label="Title"
              value={values.text}
              required
              autoFocus={isNew}
              disabled={isCreating}
              onChange={(e) => edit('text', e.target.value)}
              onBlur={finishText}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isNew) {
                  e.preventDefault();
                  e.target.blur();
                }
              }}
              slotProps={{ input: { maxLength: 255 } }}
            />
          </div>
          <div className={styles.row}>
            <Field
              label="Description"
              value={values.description}
              multiline
              minRows={2}
              maxRows={6}
              disabled={isCreating}
              onChange={(e) => edit('description', e.target.value)}
              onBlur={finishText}
            />
          </div>
          <div className={styles.paired}>
            <Field
              label="Assignee"
              value={values.assignee ?? ''}
              disabled={roster.members === null || isCreating}
              onChange={(e) => edit('assignee', e.target.value || null, true)}
            >
              <MenuItem value="">Unassigned</MenuItem>
              {task.assignee && !roster.members?.some((member) => member.id === task.assignee) && (
                <MenuItem value={task.assignee} disabled>
                  {task.assignee_name}
                </MenuItem>
              )}
              {roster.members?.map((member) => (
                <MenuItem key={member.id} value={member.id}>
                  {member.display_name}
                </MenuItem>
              ))}
            </Field>
            <Field
              label="Priority"
              value={values.priority ?? ''}
              disabled={isCreating}
              onChange={(e) => edit('priority', e.target.value || null, true)}
            >
              <MenuItem value="">No priority</MenuItem>
              {priorities.map((priority) => (
                <MenuItem key={priority} value={priority}>
                  {priority}
                </MenuItem>
              ))}
            </Field>
          </div>
          <div className={styles.paired}>
            <Field
              label="Status"
              value={values.status}
              disabled={isCreating}
              onChange={(e) => edit('status', e.target.value, true)}
            >
              {statuses.map((status) => (
                <MenuItem key={status} value={status}>
                  {status}
                </MenuItem>
              ))}
            </Field>
            <Calendar
              label="Due date"
              value={values.due_date}
              disabled={isCreating}
              onChange={(date) => edit('due_date', date, true)}
              textFieldProps={{
                className: styles.field,
                slotProps: { inputLabel: { shrink: true }, input: { notched: false } },
              }}
            />
          </div>
        </form>
        {roster.error && <Alert severity="error">{roster.error}</Alert>}
        {error && (
          <Alert
            severity="error"
            action={
              !isNew && (
                <Button
                  color="inherit"
                  size="small"
                  disabled={saving}
                  onClick={() => {
                    setDraft({});
                    setError('');
                  }}
                >
                  Discard edits
                </Button>
              )
            }
          >
            {error}
          </Alert>
        )}
        <TicketRecord task={task} boardName={boardName} listName={listName} />
      </DialogContent>
      {isNew && (
        <DialogActions className={styles.actions}>
          <Button onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disableElevation
            type="submit"
            form={formId}
            disabled={saving || !values.text.trim()}
          >
            Add task
          </Button>
        </DialogActions>
      )}
    </Dialog>
  );
}
