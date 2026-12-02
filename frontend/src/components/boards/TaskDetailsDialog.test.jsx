import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test-helpers/utils';
import TaskDetailsDialog from './TaskDetailsDialog';

function renderDialog(task, props = {}) {
  return renderWithProviders(
    <TaskDetailsDialog
      task={task}
      boardName="Studio"
      listName="Print prep"
      roster={{ members: [], error: '' }}
      onSave={vi.fn()}
      onClose={vi.fn()}
      {...props}
    />,
  );
}

test('expands and collapses the ticket record with its lists, actors and dates', async () => {
  const user = userEvent.setup();
  const task = {
    id: 27,
    text: 'Proof the cover',
    status: 'Complete',
    lists: [
      { id: 5, name: 'Print prep' },
      { id: 6, name: 'Studio backlog' },
    ],
    created_by_name: 'Alex',
    updated_by_name: 'Sam Rivera',
    completed_by_name: 'Maya Lane',
    created_at: '2026-11-20T18:00:00Z',
    updated_at: '2026-11-30T18:00:00Z',
    completed_at: '2026-11-29T18:00:00Z',
  };
  renderDialog(task);
  const toggle = screen.getByRole('button', { name: 'Ticket Record', expanded: false });
  expect(screen.queryByText('Ticket ID')).not.toBeInTheDocument();
  await user.click(toggle);
  for (const [name, value] of Object.entries({
    'Ticket ID': '27',
    Board: 'Studio',
    Lists: 'Print prep, Studio backlog',
    'Created by': 'Alex',
    'Updated by': 'Sam Rivera',
    'Closed by': 'Maya Lane',
  })) {
    expect(screen.getByRole('definition', { name })).toHaveTextContent(value);
  }
  for (const [name, value] of Object.entries({
    'Created at': task.created_at,
    'Updated at': task.updated_at,
    'Closed at': task.completed_at,
  })) {
    const date = new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' });
    expect(screen.getByRole('definition', { name })).toHaveTextContent(date);
    expect(screen.getByText(date, { selector: 'time' })).toHaveAttribute('datetime', value);
  }
  await user.click(screen.getByRole('button', { name: 'Ticket Record', expanded: true }));
  expect(screen.queryByRole('definition', { name: 'Closed by' })).not.toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText('Ticket ID')).not.toBeInTheDocument());
});

test('shows a plain dash for missing people and dates on a completed task', async () => {
  const user = userEvent.setup();
  renderDialog({
    id: 27,
    text: 'Proof the cover',
    status: 'Complete',
    completed_by_name: null,
    completed_at: null,
  });
  await user.click(screen.getByRole('button', { name: 'Ticket Record' }));
  for (const name of [
    'Created by',
    'Created at',
    'Updated by',
    'Updated at',
    'Closed by',
    'Closed at',
  ]) {
    expect(screen.getByRole('definition', { name })).toHaveTextContent(/^-$/);
  }
  expect(screen.getByRole('definition', { name: 'Lists' })).toHaveTextContent('Print prep');
});

test('shows a plain dash for a new ticket with no ID, board, or list context', async () => {
  const user = userEvent.setup();
  renderDialog({}, { boardName: null, listName: null });
  await user.click(screen.getByRole('button', { name: 'Ticket Record' }));
  for (const name of ['Ticket ID', 'Board', 'Lists']) {
    expect(screen.getByRole('definition', { name })).toHaveTextContent(/^-$/);
  }
});

test('follows the visible field order when tabbing through a new task', async () => {
  const user = userEvent.setup();
  renderDialog({});
  expect(screen.getByRole('textbox', { name: /Title/ })).toHaveFocus();
  for (const name of ['Description', 'Assignee', 'Priority', 'Status']) {
    await user.tab();
    expect(screen.getByLabelText(name)).toHaveFocus();
  }
  await user.tab();
  expect(screen.getByRole('spinbutton', { name: 'Month' })).toHaveFocus();
});

test('requires a non-blank title and saves a new task with its trimmed title', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn().mockResolvedValue({ id: 27 });
  const onClose = vi.fn();
  renderDialog({}, { onSave, onClose });
  const submit = screen.getByRole('button', { name: 'Add task' });
  const title = screen.getByRole('textbox', { name: /Title/ });
  await user.type(title, '  ');
  expect(submit).toBeDisabled();
  await user.type(title, 'Proof the cover  ');
  await user.click(submit);
  expect(onSave).toHaveBeenCalledExactlyOnceWith({ text: 'Proof the cover' });
  expect(onClose).toHaveBeenCalledOnce();
});
