import { isClosed, statusLabel, taskStatuses } from './taskStatus';

test('displays the five task statuses and includes legacy completions in closed tasks', () => {
  expect(taskStatuses.map(statusLabel)).toEqual([
    'Not Started',
    'In Progress',
    'Blocked',
    'Done',
    'Cancelled',
  ]);
  expect(taskStatuses.filter(isClosed)).toEqual(['Complete', 'Cancelled']);
});
