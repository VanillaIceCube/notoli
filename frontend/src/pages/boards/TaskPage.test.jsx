import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { createDeferred, renderWithProviders } from '../../test-helpers/utils';
import {
  getSessionVersion,
  rotateSessionTokens,
  startSession,
} from '../../services/authentication/sessionState';
import {
  fetchBoard,
  fetchSettings,
  fetchTask,
  fetchTaskActivity,
  postTaskComment,
  updateTask,
} from '../../services/boards/notoliApiClient';
import TaskPage from './TaskPage';

vi.mock('../../services/boards/notoliApiClient', () => ({
  fetchBoard: vi.fn(),
  fetchSettings: vi.fn(),
  fetchTask: vi.fn(),
  fetchTaskActivity: vi.fn(),
  postTaskComment: vi.fn(),
  updateTask: vi.fn(),
}));
const note = {
  id: 12,
  text: 'Review the poster',
  description: 'Check the proof.',
  status: 'In Progress',
  assignee: 8,
  assignee_name: 'Maya Lane',
  due_date: '2028-02-29',
  priority: 'High',
  created_by_name: 'Alex Chen',
  lists: [{ id: 7, name: 'Print prep' }],
  updated_at: '2026-12-11T09:26:00Z',
};
const events = [
  {
    id: 4,
    kind: 'change',
    actor_name: 'Maya Lane',
    created_at: '2026-12-11T09:26:00Z',
    source: 'mcp',
    changes: { status: { from: 'Not Started', to: 'In Progress' } },
  },
  {
    id: 5,
    kind: 'comment',
    actor_name: 'Sam Rivera',
    created_at: '2026-12-11T09:32:00Z',
    body: 'Proof attached.',
  },
];

function open(route = '/board/2/task/12?list=7', settingsUpdate) {
  const setAppBarHeader = vi.fn();
  renderWithProviders(
    <Routes>
      <Route
        path="/board/:boardId/task/:taskId"
        element={
          <TaskPage
            active
            onPageReady={vi.fn()}
            setAppBarHeader={setAppBarHeader}
            settingsUpdate={settingsUpdate}
          />
        }
      />
      <Route path="/board/2/list/7" element={<p>Checklist</p>} />
      <Route path="/board/2" element={<p>Board</p>} />
    </Routes>,
    { routeEntries: [route] },
  );
  return setAppBarHeader;
}
beforeEach(() => {
  vi.resetAllMocks();
  fetchSettings.mockResolvedValue({ descriptive_task_modal: true });
  fetchBoard.mockResolvedValue({
    id: 2,
    name: 'Studio',
    eligible_assignees: [{ id: 8, display_name: 'Maya Lane' }],
  });
  fetchTask.mockResolvedValue(note);
  fetchTaskActivity.mockResolvedValue({ results: events, has_more: false });
});

test.each([
  ['?list=7', 'Checklist'],
  ['', 'Board'],
])(
  'a disabled note link returns to its parent without loading details (%s)',
  async (query, parent) => {
    const preferences = createDeferred();
    fetchSettings.mockReturnValueOnce(preferences.promise);
    open('/board/2/task/12' + query, { preferences: { descriptive_task_modal: true } });
    expect(fetchTask).not.toHaveBeenCalled();
    await act(async () => preferences.resolve({ descriptive_task_modal: false }));
    expect(await screen.findByText(parent)).toBeVisible();
    expect(fetchTask).not.toHaveBeenCalled();
    expect(fetchTaskActivity).not.toHaveBeenCalled();
  },
);

test('a failed initial settings check keeps note content hidden', async () => {
  fetchSettings.mockRejectedValue(new Error('Offline'));
  open();
  expect(await screen.findByText('Checklist')).toBeVisible();
  expect(fetchTask).not.toHaveBeenCalled();
});

test.each([
  ['window focus', () => fireEvent.focus(window)],
  ['token rotation', () => rotateSessionTokens({ access: 'new' }, getSessionVersion(), 'refresh')],
])('an open note respects the updated preference after %s', async (_, refresh) => {
  startSession({ access: 'old', refresh: 'refresh' });
  open();
  await screen.findByRole('heading', { name: note.text });
  fetchSettings.mockResolvedValue({ descriptive_task_modal: false });
  act(refresh);
  expect(await screen.findByText('Checklist')).toBeVisible();
  expect(screen.queryByText(note.text)).not.toBeInTheDocument();
});

test.each([
  [7, 'Print prep'],
  [9, 'Review'],
  [99, ''],
])('uses the originating list for list ID %i', async (id, label) => {
  fetchTask.mockResolvedValue({ ...note, lists: [...note.lists, { id: 9, name: 'Review' }] });
  const header = open('/board/2/task/12?list=' + id);
  expect(await screen.findByRole('heading', { name: note.text })).toBeVisible();
  expect(header).toHaveBeenLastCalledWith(label);
});

test('a failed title save keeps the draft until the user cancels', async () => {
  const user = userEvent.setup();
  open();
  updateTask.mockRejectedValueOnce(Object.assign(new Error('HTTP 503'), { status: 503 }));
  await user.click(await screen.findByRole('button', { name: 'Edit title' }));
  const title = screen.getByRole('textbox', { name: 'Title' });
  await user.clear(title);
  await user.type(title, 'Final proof{Enter}');
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save title.');
  expect(title).toHaveValue('Final proof');
  expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
  await user.click(screen.getByRole('button', { name: 'Cancel title edit' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: note.text })).toBeVisible();
});

test('edits the title and description inline and saves drawer fields separately', async () => {
  const user = userEvent.setup();
  open();
  expect(await screen.findByRole('heading', { name: note.text })).toBeVisible();
  updateTask.mockImplementation(async (_id, changes) => ({ ...note, ...changes }));
  await user.click(screen.getByRole('button', { name: 'Edit title' }));
  const title = screen.getByRole('textbox', { name: 'Title' });
  await user.clear(title);
  expect(screen.getByRole('button', { name: 'Save title' })).toBeDisabled();
  await user.type(title, 'Final proof{Enter}');
  expect(await screen.findByRole('heading', { name: 'Final proof' })).toBeVisible();
  const saving = createDeferred();
  updateTask.mockReturnValueOnce(saving.promise);
  const description = screen.getByRole('textbox', { name: 'Description' });
  await user.clear(description);
  await user.tab();
  expect(updateTask).toHaveBeenLastCalledWith('12', { description: '' }, note.updated_at);
  expect(description).toHaveAttribute('readonly');
  await act(() => saving.resolve({ ...note, text: 'Final proof', description: '' }));
  expect(description).toHaveValue('');
  await user.click(screen.getByRole('button', { name: 'Details' }));
  expect(screen.getByRole('definition', { name: 'Lists' })).toHaveTextContent('Print prep');
  expect(screen.getByRole('combobox', { name: 'Assignee' })).toHaveTextContent('Maya Lane');
  await user.click(screen.getByRole('combobox', { name: 'Priority' }));
  expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
    'Very Low',
    'Low',
    'Medium',
    'High',
    'Very High',
  ]);
  await user.click(screen.getByRole('option', { name: 'Very Low' }));
  expect(updateTask).toHaveBeenLastCalledWith('12', { priority: 'Very Low' }, note.updated_at);
  await user.click(screen.getByRole('combobox', { name: 'Status' }));
  expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
    'Not Started',
    'In Progress',
    'Blocked',
    'Done',
    'Cancelled',
  ]);
  await user.click(screen.getByRole('option', { name: 'Done' }));
  expect(updateTask).toHaveBeenLastCalledWith('12', { status: 'Complete' }, note.updated_at);
  expect(updateTask).toHaveBeenCalledTimes(4);
});

test.each(['Title', 'Description'])(
  'polling keeps the original revision for a dirty %s',
  async (label) => {
    const latest = {
      ...note,
      text: 'New title',
      description: 'New description',
      updated_at: '2026-12-11T10:00:00Z',
    };
    fetchTask.mockResolvedValueOnce(note).mockResolvedValue(latest);
    updateTask.mockRejectedValueOnce(Object.assign(new Error('Task changed'), { status: 409 }));
    vi.useFakeTimers();
    try {
      await act(async () => open());
      if (label === 'Title') fireEvent.click(screen.getByRole('button', { name: 'Edit title' }));
      const editor = screen.getByRole('textbox', { name: label });
      fireEvent.change(editor, { target: { value: 'My draft' } });
      await act(() => vi.advanceTimersByTimeAsync(4000));
      expect(fetchTask).toHaveBeenCalledTimes(2);
      expect(editor).toHaveValue('My draft');
      await act(async () => {
        if (label === 'Title') fireEvent.click(screen.getByRole('button', { name: 'Save title' }));
        else fireEvent.blur(editor);
      });
      expect(updateTask).toHaveBeenCalledExactlyOnceWith(
        '12',
        { [label === 'Title' ? 'text' : 'description']: 'My draft' },
        note.updated_at,
      );
      expect(editor).toHaveValue('My draft');
      expect(screen.getByRole('alert')).toHaveTextContent(
        'This task changed while you were editing.',
      );
      expect(fetchTask).toHaveBeenCalledTimes(3);
      if (label === 'Title') {
        fireEvent.click(screen.getByRole('button', { name: 'Cancel title edit' }));
        fireEvent.click(screen.getByRole('button', { name: 'Edit title' }));
        expect(screen.getByRole('textbox', { name: label })).toHaveValue(latest.text);
      } else {
        fireEvent.blur(editor);
        fireEvent.click(screen.getByRole('button', { name: 'Close draft' }));
        expect(editor).toHaveValue(latest.description);
      }
      expect(updateTask).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  },
);

test('a stale property change refreshes the drawer and waits for a new selection', async () => {
  const user = userEvent.setup();
  const latest = { ...note, status: 'Blocked', updated_at: '2026-12-11T10:00:00Z' };
  fetchTask.mockResolvedValueOnce(note).mockResolvedValue(latest);
  updateTask
    .mockRejectedValueOnce(Object.assign(new Error(), { status: 409 }))
    .mockResolvedValueOnce({ ...latest, status: 'Complete' });
  open();
  await user.click(await screen.findByRole('button', { name: 'Details' }));
  const status = screen.getByRole('combobox', { name: 'Status' });
  await user.click(status);
  await user.click(screen.getByRole('option', { name: 'Done' }));
  expect(await screen.findByText('This task changed. Review it before updating.')).toBeVisible();
  expect(status).toHaveTextContent('Blocked');
  expect(updateTask).toHaveBeenCalledExactlyOnceWith('12', { status: 'Complete' }, note.updated_at);
  await user.click(status);
  await user.click(screen.getByRole('option', { name: 'Done' }));
  expect(updateTask).toHaveBeenLastCalledWith('12', { status: 'Complete' }, latest.updated_at);
});

test('a refresh started before a save cannot overwrite the new description', async () => {
  const refresh = createDeferred();
  const save = createDeferred();
  fetchTask.mockResolvedValueOnce(note).mockReturnValueOnce(refresh.promise);
  updateTask.mockReturnValueOnce(save.promise);
  vi.useFakeTimers();
  try {
    await act(async () => open());
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(fetchTask).toHaveBeenCalledTimes(2);
    const description = screen.getByRole('textbox', { name: 'Description' });
    fireEvent.change(description, { target: { value: 'Approved' } });
    fireEvent.blur(description);
    await act(() => save.resolve({ ...note, description: 'Approved' }));
    expect(description).not.toHaveAttribute('readonly');
    await act(() => refresh.resolve(note));
    expect(description).toHaveValue('Approved');
    expect(updateTask).toHaveBeenCalledExactlyOnceWith(
      '12',
      { description: 'Approved' },
      note.updated_at,
    );
  } finally {
    vi.useRealTimers();
  }
});

test('shows chronological discussion and immutable changes, and keeps an unsent comment in the details drawer', async () => {
  const user = userEvent.setup();
  open();
  const list = await screen.findByRole('list', { name: 'Chronological activity' });
  const rows = within(list).getAllByRole('listitem');
  expect(rows[0]).toHaveTextContent('Maya Lane');
  expect(rows[0]).toHaveTextContent('via MCP');
  expect(rows[1]).toHaveTextContent('Proof attached.');
  expect(rows[1]).toHaveTextContent('Sam Rivera commented');
  expect(within(rows[0]).getByText('Not Started')).toBeVisible();
  const draft = screen.getByRole('textbox', { name: 'Add a comment' });
  await user.type(draft, 'Ready for print');
  await user.click(screen.getByRole('button', { name: 'Details' }));
  await user.click(screen.getByRole('button', { name: 'Close details' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(draft).toHaveValue('Ready for print');
  postTaskComment.mockResolvedValue({ ...events[1], id: 8, body: 'Ready for print' });
  await user.click(screen.getByRole('button', { name: 'Post comment' }));
  expect(postTaskComment).toHaveBeenCalledExactlyOnceWith('12', 'Ready for print');
  expect(await within(list).findByText('Ready for print')).toBeVisible();
  expect(draft).toHaveValue('');
  expect(updateTask).not.toHaveBeenCalled();
});

test('retries a failed comment with the edited draft', async () => {
  const user = userEvent.setup();
  open();
  const draft = await screen.findByLabelText('Add a comment');
  postTaskComment
    .mockRejectedValueOnce(new Error('Couldn’t post comment.'))
    .mockResolvedValueOnce({ ...events[1], id: 8, body: 'Ready now' });
  await user.type(draft, 'Ready');
  await user.click(screen.getByRole('button', { name: 'Post comment' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t post comment.');
  expect(draft).toHaveValue('Ready');
  await user.type(draft, ' now');
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  expect(postTaskComment).toHaveBeenLastCalledWith('12', 'Ready now');
  await waitFor(() => expect(draft).toHaveValue(''));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('merges older history and incoming changes around a locally posted comment', async () => {
  const user = userEvent.setup();
  const earlier = { ...events[1], id: 2, body: 'Initial proof.' };
  const next = {
    ...events[0],
    id: 6,
    changes: { status: { from: 'In Progress', to: 'Complete' } },
  };
  const own = { ...events[1], id: 8, body: 'Final proof approved.' };
  fetchTaskActivity.mockImplementation(async (_id, options) => {
    if (options.before) return { results: [earlier], has_more: false };
    if (options.after === 5) return { results: [next, own], has_more: false };
    return { results: events, has_more: true };
  });
  postTaskComment.mockResolvedValue(own);
  open();
  await user.click(await screen.findByRole('button', { name: 'Load earlier activity' }));
  await user.type(screen.getByLabelText('Add a comment'), own.body);
  await user.click(screen.getByRole('button', { name: 'Post comment' }));
  await user.type(screen.getByRole('textbox', { name: 'Description' }), '!');
  updateTask.mockResolvedValue({
    ...note,
    description: 'Updated',
    updated_at: '2026-12-11T09:33:00Z',
  });
  await user.tab();
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(5));
  const rows = screen.getAllByRole('listitem');
  expect(rows[0]).toHaveTextContent(earlier.body);
  expect(rows[1]).toHaveTextContent('Not Started');
  expect(rows[3]).toHaveTextContent('Done');
  expect(rows[3]).toHaveTextContent('closed this ticket');
  expect(rows[4]).toHaveTextContent(own.body);
  fetchTaskActivity.mockRejectedValue(Object.assign(new Error(), { status: 403 }));
  await user.type(screen.getByRole('textbox', { name: 'Description' }), '!');
  updateTask.mockResolvedValue({
    ...note,
    description: 'Updated!',
    updated_at: '2026-12-11T09:34:00Z',
  });
  await user.tab();
  expect(await screen.findByRole('alert')).toHaveTextContent('You do not have access');
  expect(screen.queryByText(own.body)).not.toBeInTheDocument();
});

test.each([
  [403, 'You do not have access to this note.'],
  [404, 'Note not found.'],
])('shows an unavailable direct link on HTTP %s', async (status, message) => {
  fetchTask.mockRejectedValue(Object.assign(new Error(), { status }));
  open();
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(screen.queryByRole('button', { name: 'Edit title' })).not.toBeInTheDocument();
  expect(fetchTaskActivity).not.toHaveBeenCalled();
});

test('a rejected edit preserves the draft and a write denial leaves only read actions', async () => {
  const user = userEvent.setup();
  open();
  await screen.findByRole('textbox', { name: 'Description' });
  await user.type(screen.getByRole('textbox', { name: 'Description' }), ' Keep this.');
  updateTask
    .mockRejectedValueOnce(new Error('Try again.'))
    .mockRejectedValueOnce(Object.assign(new Error(), { status: 403 }));
  await user.tab();
  expect(await screen.findByRole('alert')).toHaveTextContent('Try again.');
  expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue(
    'Check the proof. Keep this.',
  );
  await user.click(screen.getByRole('button', { name: 'Retry description' }));
  await waitFor(() => expect(screen.getByText('This note is read-only.')).toBeVisible());
  expect(screen.queryByRole('button', { name: 'Edit title' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Post comment' })).not.toBeInTheDocument();
});
