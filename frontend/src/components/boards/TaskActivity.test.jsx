import { screen } from '@testing-library/react';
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
  renderWithProviders(<TaskActivity active writable taskId="12" authorName="Sam Rivera" />);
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
  renderWithProviders(<TaskActivity active writable taskId="12" authorName="Sam Rivera" />);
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
  expect(screen.queryByText('Approved')).not.toBeInTheDocument();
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
