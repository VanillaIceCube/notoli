import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format } from 'date-fns';
import { renderWithProviders } from '../../test-helpers/utils';
import TaskDueDateField from './TaskDueDateField';

test('browses months without saving and selects a calendar day with the keyboard', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  renderWithProviders(<TaskDueDateField value="2028-02-29" onChange={onChange} />);
  const open = screen.getByRole('button', { name: 'Open due date calendar' });
  await user.click(open);
  expect(
    screen.getByRole('gridcell', { name: 'Tuesday, February 29, 2028', selected: true }),
  ).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Next month' }));
  expect(screen.getByRole('combobox', { name: 'Calendar month' })).toHaveValue('2');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  expect(onChange).not.toHaveBeenCalled();

  await user.click(open);
  expect(screen.getByRole('gridcell', { name: 'Tuesday, February 29, 2028' })).toHaveFocus();
  await user.keyboard('{ArrowRight}{Enter}');
  expect(onChange).toHaveBeenCalledExactlyOnceWith('2028-03-01');
});

test('Today uses the local calendar date and Clear date removes it', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  renderWithProviders(<TaskDueDateField value="2001-01-10" onChange={onChange} />);
  const open = screen.getByRole('button', { name: 'Open due date calendar' });
  await user.click(open);
  await user.click(screen.getByRole('button', { name: 'Today' }));
  expect(onChange).toHaveBeenLastCalledWith(format(new Date(), 'yyyy-MM-dd'));
  await user.click(open);
  await user.click(screen.getByRole('button', { name: 'Clear date' }));
  expect(onChange).toHaveBeenLastCalledWith(null);
});

test('opens a saved four-digit year with leading zeroes in its original century', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  renderWithProviders(<TaskDueDateField value="0099-12-30" onChange={onChange} />);
  await user.click(screen.getByRole('button', { name: 'Open due date calendar' }));
  const december = screen.getByRole('grid', { name: 'December 0099' });
  expect(december).toBeVisible();
  await user.click(screen.getByRole('gridcell', { name: /December 31, 0099/ }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith('0099-12-31');
});
