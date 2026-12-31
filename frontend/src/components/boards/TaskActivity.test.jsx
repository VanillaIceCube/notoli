import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test-helpers/utils';
import { fetchTaskActivity, postTaskComment } from '../../services/boards/notoliApiClient';
import TaskActivity from './TaskActivity';

vi.mock('../../services/boards/notoliApiClient', () => ({
  fetchTaskActivity: vi.fn(),
  postTaskComment: vi.fn(),
}));

beforeEach(() => {
  const change = {
    kind: 'change',
    id: 3,
    actor_name: 'Alex Chen',
    created_at: '2026-12-11T10:00:00Z',
    changes: {
      description: { from: 'Draft', to: 'Approved' },
      status: { from: 'Blocked', to: 'Cancelled' },
      priority: { from: 'Medium', to: 'High' },
      due_date: { from: null, to: '2026-12-14' },
      assignee: { from: null, to: { name: 'Maya Lane' } },
    },
  };
  fetchTaskActivity.mockImplementation(async (_id, { kind }) => ({
    results: kind === 'comments' ? [] : [change],
    has_more: false,
  }));
});

test('shows all changes from a single edit without expanding any rows', async () => {
  renderWithProviders(
    <TaskActivity
      settings={{
        activity_default_filter: 'all',
        compact_actions: false,
        group_field_changes: true,
      }}
      active
      writable
      taskId="12"
      authorName="Sam Rivera"
    />,
  );
  expect(await screen.findByText('Approved')).toBeVisible();
  const date = new Date('2026-12-14T00:00:00Z').toLocaleDateString(undefined, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  });
  for (const value of [
    'Draft',
    'Blocked',
    'Cancelled',
    'Unassigned',
    'Maya Lane',
    'Medium',
    'High',
    'No date',
    date,
  ]) {
    expect(screen.getByText(value)).toBeVisible();
  }
  expect(screen.getAllByRole('img', { name: 'changed to' })).toHaveLength(4);
});

test('keeps a comment draft through filtering and a failed post, then shows the retry once', async () => {
  const user = userEvent.setup();
  renderWithProviders(
    <TaskActivity
      settings={{
        activity_default_filter: 'all',
        compact_actions: false,
        group_field_changes: true,
      }}
      active
      writable
      taskId="12"
      authorName="Sam Rivera"
    />,
  );
  expect(await screen.findByText('Approved')).toBeVisible();
  expect(screen.getByText('SR')).toBeVisible();
  const filter = screen.getByLabelText('Filter activity');
  const draft = screen.getByLabelText('Add a comment');
  const send = screen.getByRole('button', { name: 'Post comment' });
  await user.type(draft, '   ');
  expect(send).toBeDisabled();
  await user.type(draft, 'Proof sent');
  await user.selectOptions(filter, 'comments');
  expect(await screen.findByText('No comments yet.')).toBeVisible();
  await waitFor(() => expect(screen.queryByText('Approved')).not.toBeInTheDocument());
  postTaskComment.mockRejectedValueOnce(new Error('Try again'));
  await user.click(send);
  expect(await screen.findByRole('alert')).toHaveTextContent('Try again');
  expect(draft).toHaveValue('   Proof sent');
  await user.selectOptions(filter, 'history');
  postTaskComment.mockResolvedValueOnce({
    id: 4,
    kind: 'comment',
    actor_name: 'Sam Rivera',
    body: 'Proof sent',
    created_at: '2026-12-11T10:02:00Z',
  });
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  expect(filter).toHaveValue('all');
  expect(await screen.findByText('Proof sent', { selector: 'p' })).toBeVisible();
  expect(screen.getByText('Approved')).toBeVisible();
});

const compact = {
  activity_default_filter: 'all',
  compact_actions: true,
  group_field_changes: true,
};
function change(id, time, overrides = {}) {
  return {
    id,
    kind: 'change',
    actor: 8,
    actor_name: 'Maya Lane',
    source: 'member',
    created_at: '2026-12-11T10:' + time + 'Z',
    changes: { priority: { from: 'Medium', to: 'High' } },
    ...overrides,
  };
}

test('keeps the single status label and icon when opening and closing its details', async () => {
  const user = userEvent.setup();
  fetchTaskActivity.mockResolvedValueOnce({
    results: [
      change(1, '00:00', {
        actor_name: 'Maya Chen',
        changes: { status: { from: 'Not Started', to: 'In Progress' } },
      }),
    ],
    has_more: false,
  });
  renderWithProviders(<TaskActivity settings={compact} active taskId="12" />);
  const header = await screen.findByRole('button', { name: /Maya Chen · Status/ });
  const icon = screen.getByTestId('PendingOutlinedIcon');
  await user.click(header);
  expect(screen.getByText('Not Started')).toBeVisible();
  expect(screen.getByRole('img', { name: 'changed to' })).toBeVisible();
  expect(screen.getByText('In Progress')).toBeVisible();
  expect(screen.queryByText('Status')).not.toBeInTheDocument();
  expect(screen.getByTestId('PendingOutlinedIcon')).toBe(icon);
  expect(header).toHaveAccessibleName(/Maya Chen · Status/);
  expect(icon).toBeVisible();
  await user.click(header);
  await waitFor(() => expect(screen.queryByText('In Progress')).not.toBeInTheDocument());
  expect(header).toHaveAccessibleName(/Maya Chen · Status/);
  expect(icon).toBeVisible();
});

test('keeps every save within five minutes of the first edit and starts a new group after it', async () => {
  const user = userEvent.setup();
  fetchTaskActivity.mockResolvedValueOnce({
    results: [
      change(1, '00:00'),
      change(2, '05:00', {
        changes: {
          priority: { from: 'High', to: 'Low' },
          description: { from: 'Original', to: 'Revised' },
        },
      }),
      change(3, '05:01'),
    ],
    has_more: false,
  });
  renderWithProviders(<TaskActivity settings={compact} active taskId="12" />);
  const group = await screen.findByRole('button', { name: /made 3 changes/ });
  expect(screen.queryByText('Revised')).not.toBeInTheDocument();
  await user.click(group);
  expect(screen.getByText('Original')).toBeVisible();
  expect(screen.getByText('Revised')).toBeVisible();
  expect(screen.getAllByText('High')).toHaveLength(2);
  expect(screen.getByText('Low')).toBeVisible();
  const single = screen.getByRole('button', { name: /Priority/ });
  expect(single).toHaveAttribute('aria-expanded', 'false');
  await user.click(single);
  expect(screen.getAllByText('Medium')).toHaveLength(2);
  expect(screen.getAllByText('Priority')).toHaveLength(2);
  expect(single).toHaveAccessibleName(/Maya Lane · Priority/);
  await user.click(group);
  expect(single).toHaveAttribute('aria-expanded', 'true');
  await waitFor(() => expect(screen.queryByText('Original')).not.toBeInTheDocument());
});

test('keeps the log visible and toggles a title and description together from their row', async () => {
  const user = userEvent.setup();
  fetchTaskActivity.mockResolvedValueOnce({
    results: [
      change(1, '00:00', {
        changes: {
          text: { from: 'Make badges', to: 'Make volunteer badges' },
          description: { from: 'Print 46 badges.', to: 'Print 46 badges and 6 blanks.' },
        },
      }),
    ],
    has_more: false,
  });
  renderWithProviders(<TaskActivity settings={compact} active taskId="12" />);
  const group = await screen.findByRole('button', { name: /made 2 changes/ });
  expect(group).not.toHaveTextContent(/fields/);
  expect(screen.getByRole('heading', { name: 'Activity log' })).toBeVisible();
  expect(screen.queryByRole('button', { name: /Activity log|Expand all/ })).not.toBeInTheDocument();
  await user.click(group);
  for (const [label, was, now] of [
    ['Title', 'Make badges', 'Make volunteer badges'],
    ['Description', 'Print 46 badges.', 'Print 46 badges and 6 blanks.'],
  ]) {
    expect(screen.getByText(label)).toBeVisible();
    const versions = within(screen.getByLabelText(label));
    expect(versions.getByText('Was')).toBeVisible();
    expect(versions.getByText(was)).toBeVisible();
    expect(versions.getByText('Now')).toBeVisible();
    expect(versions.getByText(now)).toBeVisible();
  }
  expect(screen.queryByRole('button', { name: 'Collapse all' })).not.toBeInTheDocument();
  await user.click(group);
  expect(screen.getByLabelText('Filter activity')).toBeVisible();
  await waitFor(() => expect(screen.queryByText('Make badges')).not.toBeInTheDocument());
  expect(group).toHaveAttribute('aria-expanded', 'false');
});

test('respects actor, source, hidden comment and unknown actor boundaries', async () => {
  fetchTaskActivity.mockResolvedValueOnce({
    results: [
      change(1, '00:00'),
      change(2, '00:01', { actor: 9 }),
      change(3, '00:02', { actor: 9, source: 'mcp' }),
      change(5, '00:03', { actor: 9, source: 'mcp', previous_id: 4 }),
      change(6, '00:04', { actor: null }),
      change(7, '00:05', { actor: null }),
    ],
    has_more: false,
  });
  renderWithProviders(<TaskActivity settings={compact} active taskId="12" />);
  expect(await screen.findAllByRole('listitem')).toHaveLength(6);
});

test('opens on Comments and can switch to individual expandable fields without changing the default', async () => {
  const user = userEvent.setup();
  const settings = { ...compact, activity_default_filter: 'comments', group_field_changes: false };
  const view = renderWithProviders(<TaskActivity settings={settings} active taskId="12" />);
  expect(await screen.findByText('No comments yet.')).toBeVisible();
  await user.selectOptions(screen.getByLabelText('Filter activity'), 'history');
  expect(await screen.findAllByRole('listitem')).toHaveLength(5);
  await user.click(screen.getByRole('button', { name: /Description/ }));
  expect(screen.queryByText('Description')).not.toBeInTheDocument();
  expect(screen.getByText('Approved')).toBeVisible();
  expect(screen.queryByText('High')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /Description/ }));
  await waitFor(() => expect(screen.queryByText('Approved')).not.toBeInTheDocument());
  view.unmount();
  renderWithProviders(<TaskActivity settings={settings} active taskId="12" />);
  expect(await screen.findByText('No comments yet.')).toBeVisible();
});
