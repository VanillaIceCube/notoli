import { useId, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  FormControl,
  FormLabel,
  IconButton,
  InputLabel,
  MenuItem,
  OutlinedInput,
  Select,
} from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import PersonOutlineRounded from '@mui/icons-material/PersonOutlineRounded';
import OutlinedFlag from '@mui/icons-material/OutlinedFlag';
import PendingOutlined from '@mui/icons-material/PendingOutlined';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import { taskStatuses, statusLabel, isClosed } from '../../utils/taskStatus';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import Calendar from '../app-core/Calendar';
import styles from './TaskEditor.module.css';

const defaults = {
  text: '',
  description: '',
  status: 'Not Started',
  assignee: null,
  priority: null,
  due_date: null,
};
const priorities = ['Low', 'Medium', 'High'];
const recordDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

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

export function TicketRecord({ task, boardName, listName }) {
  const lists = task.lists
    ? task.lists.map((list) => list.name).join(', ') || 'No lists'
    : listName;
  return (
    <section className={styles.record}>
      <h3 className={styles.recordTitle}>
        <AssignmentOutlined fontSize="small" /> Ticket Record
      </h3>
      <dl className={styles.facts}>
        <RecordField label="Ticket ID">{task.id}</RecordField>
        <RecordField label="Board">{boardName || task.board}</RecordField>
        <RecordField label="Lists">{lists}</RecordField>
        <RecordField label="Created by">{task.created_by_name}</RecordField>
        <RecordField label="Created at">{formatRecordDate(task.created_at)}</RecordField>
        <RecordField label="Updated by">{task.updated_by_name}</RecordField>
        <RecordField label="Updated at">{formatRecordDate(task.updated_at)}</RecordField>
        {isClosed(task.status) && (
          <>
            <RecordField label="Closed by">{task.completed_by_name}</RecordField>
            <RecordField label="Closed at">{formatRecordDate(task.completed_at)}</RecordField>
          </>
        )}
      </dl>
    </section>
  );
}

function Field({ label, icon, children, required, disabled, ...props }) {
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
        {icon}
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

function DueDateLabel({ children, ...props }) {
  return (
    <InputLabel {...props}>
      <CalendarTodayOutlined />
      {children}
    </InputLabel>
  );
}

export function TaskProperties({ values, roster, saving, edit }) {
  return (
    <div className={styles.content}>
      <div className={styles.paired}>
        <Field
          icon={<PersonOutlineRounded />}
          label="Assignee"
          value={values.assignee ?? ''}
          disabled={roster.members === null || saving}
          onChange={(e) => edit('assignee', e.target.value || null)}
        >
          <MenuItem value="">Unassigned</MenuItem>
          {values.assignee && !roster.members?.some((member) => member.id === values.assignee) && (
            <MenuItem value={values.assignee} disabled>
              {values.assignee_name}
            </MenuItem>
          )}
          {roster.members?.map((member) => (
            <MenuItem key={member.id} value={member.id}>
              {member.display_name}
            </MenuItem>
          ))}
        </Field>
        <Field
          icon={<OutlinedFlag />}
          label="Priority"
          value={values.priority ?? ''}
          disabled={saving}
          onChange={(e) => edit('priority', e.target.value || null)}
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
          icon={<PendingOutlined />}
          label="Status"
          value={values.status}
          disabled={saving}
          onChange={(e) => edit('status', e.target.value)}
        >
          {taskStatuses.map((status) => (
            <MenuItem key={status} value={status}>
              {statusLabel(status)}
            </MenuItem>
          ))}
        </Field>
        <Calendar
          label="Due date"
          value={values.due_date}
          disabled={saving}
          onChange={(date) => edit('due_date', date)}
          textFieldProps={{
            className: styles.field,
            slots: { inputLabel: DueDateLabel },
            slotProps: { inputLabel: { shrink: true }, input: { notched: false } },
          }}
        />
      </div>
      {roster.error && <Alert severity="warning">{roster.error}</Alert>}
    </div>
  );
}

function changedFields(snapshot) {
  const changes = {};
  for (const [field, draftValue] of Object.entries(snapshot)) {
    const value = field === 'text' ? draftValue.trim() : draftValue;
    if (field === 'text' && !value) throw new Error('Enter a title.');
    if (value !== defaults[field]) changes[field] = value;
  }
  return changes;
}

export default function TaskEditor({ task, boardName, listName, roster, onSave, onClose }) {
  const titleId = useId();
  const [draft, setDraft] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const values = { ...defaults, ...task, ...draft };

  function edit(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onSave(changedFields({ ...draft, text: values.text }));
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const form = (
    <form onSubmit={submit} className={styles.content} aria-label="New task">
      <div className={styles.row}>
        <Field
          label="Title"
          value={values.text}
          required
          autoFocus
          disabled={saving}
          onChange={(e) => edit('text', e.target.value)}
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
          disabled={saving}
          onChange={(e) => edit('description', e.target.value)}
        />
      </div>
      <TaskProperties values={values} roster={roster} saving={saving} edit={edit} />
      {error && <Alert severity="error">{error}</Alert>}
      <TicketRecord task={task} boardName={boardName} listName={listName} />
      <div className={styles.actions}>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disableElevation
          type="submit"
          disabled={saving || !values.text.trim()}
        >
          {saving ? 'Saving…' : 'Add task'}
        </Button>
      </div>
    </form>
  );
  return (
    <Dialog
      open
      maxWidth={false}
      aria-labelledby={titleId}
      onClose={saving ? undefined : onClose}
      slotProps={{ paper: { className: styles.paper }, backdrop: { className: styles.scrim } }}
    >
      <header className={styles.header}>
        <DialogTitle className={styles.title} id={titleId}>
          New task
        </DialogTitle>
        <IconButton className={styles.close} aria-label="Close" onClick={onClose} disabled={saving}>
          <CloseRounded fontSize="small" />
        </IconButton>
      </header>
      <DialogContent className={styles.content}>{form}</DialogContent>
    </Dialog>
  );
}
