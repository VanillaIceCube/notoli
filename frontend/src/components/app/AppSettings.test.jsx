import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createDeferred } from '../../test-helpers/utils';
import AppSettings from './AppSettings';
import {
  fetchSettings,
  fetchVisibility,
  saveSettings,
} from '../../services/boards/notoliApiClient';

vi.mock('../../services/boards/notoliApiClient', () => ({
  fetchSettings: vi.fn(),
  fetchVisibility: vi.fn(),
  saveSettings: vi.fn(),
}));

beforeEach(() => {
  vi.resetAllMocks();
  fetchVisibility.mockResolvedValue({ boards: [], lists: [] });
  const defaults = {
    auto_hide_timing: 'off',
    descriptive_task_modal: false,
    activity_default_filter: 'all',
    compact_actions: true,
    group_field_changes: true,
  };
  fetchSettings.mockResolvedValue(defaults);
  saveSettings.mockImplementation(async (changes) => ({ ...defaults, ...changes }));
});

test('loads the saved timing on open, saves a new choice, and reads it again on reopen', async () => {
  const user = userEvent.setup();
  const onClose = vi.fn();
  const onOpenVisibility = vi.fn();
  const { rerender } = render(
    <AppSettings open onClose={onClose} onOpenVisibility={onOpenVisibility} />,
  );
  await user.click(screen.getByRole('button', { name: 'Board/List Visibility' }));
  expect(onOpenVisibility).toHaveBeenCalledOnce();
  const timing = screen.getByRole('combobox', { name: /Auto-hide/ });
  await waitFor(() => expect(timing).toHaveTextContent('Off'));
  expect(screen.queryByText('After completion')).not.toBeInTheDocument();
  await user.click(timing);
  expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
    'Off',
    'Immediately',
    '5 min',
    '24 hr',
  ]);
  await user.click(screen.getByRole('option', { name: '24 hr' }));
  expect(saveSettings).toHaveBeenCalledWith({ auto_hide_timing: '24h' });
  await user.click(screen.getByRole('button', { name: 'Close settings' }));
  expect(onClose).toHaveBeenCalledOnce();
  rerender(<AppSettings open={false} onClose={onClose} />);
  fetchSettings.mockResolvedValue({ auto_hide_timing: '5m' });
  rerender(<AppSettings open onClose={onClose} />);
  await waitFor(() => expect(timing).toHaveTextContent('5 min'));
});

test('allows retry after load failure and restores the saved option after a failed change', async () => {
  const user = userEvent.setup();
  fetchSettings.mockRejectedValueOnce(new Error('offline'));
  saveSettings.mockRejectedValueOnce(new Error('offline'));
  render(<AppSettings open onClose={vi.fn()} />);
  await user.click(await screen.findByRole('button', { name: 'Retry' }));
  expect(screen.getByRole('group', { name: 'Task preferences' })).toHaveFocus();
  const timing = screen.getByRole('combobox', { name: /Auto-hide/ });
  await waitFor(() => expect(timing).toBeEnabled());
  await user.click(timing);
  await user.click(screen.getByRole('option', { name: 'Immediately' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save');
  expect(timing).toHaveTextContent('Off');
});

test('defaults to all activity with compact actions and grouping enabled', async () => {
  const user = userEvent.setup();
  render(<AppSettings open />);
  const filter = screen.getByRole('combobox', { name: /Open tasks on/ });
  await waitFor(() => expect(filter).toHaveTextContent('All activity'));
  await user.click(filter);
  expect(screen.getAllByRole('option').map((item) => item.textContent)).toEqual([
    'Comments',
    'All activity',
  ]);
  await user.click(screen.getByRole('option', { name: 'Comments' }));
  expect(saveSettings).toHaveBeenCalledWith({ activity_default_filter: 'comments' });
  const group = screen.getByRole('switch', { name: 'Group field changes' });
  expect(group).toBeChecked();
  expect(screen.getByRole('switch', { name: 'Compact actions' })).toBeChecked();
  expect(screen.queryByText(/within 5 minutes/)).not.toBeInTheDocument();
  await user.click(group);
  expect(saveSettings).toHaveBeenLastCalledWith({ group_field_changes: false });
  await user.click(screen.getByRole('switch', { name: 'Compact actions' }));
  expect(saveSettings).toHaveBeenLastCalledWith({ compact_actions: false });
  expect(group).toBeDisabled();
});

test('the Views switch saves independently and restores its value after a failed save', async () => {
  const user = userEvent.setup();
  render(<AppSettings open />);
  expect(screen.getByRole('group', { name: 'Task preferences' })).toBeVisible();
  const toggle = screen.getByRole('switch', { name: 'Descriptive Tasks' });
  await waitFor(() => expect(toggle).toBeEnabled());
  expect(toggle).not.toBeChecked();
  await user.click(toggle);
  expect(saveSettings).toHaveBeenCalledWith({ descriptive_task_modal: true });
  expect(toggle).toBeChecked();
  saveSettings.mockRejectedValueOnce(new Error('offline'));
  await user.click(toggle);
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save');
  expect(toggle).toBeChecked();
  await user.click(toggle);
  expect(saveSettings).toHaveBeenLastCalledWith({ descriptive_task_modal: false });
  expect(toggle).not.toBeChecked();
});

test('closing during a save returns the confirmed preference to the checklist', async () => {
  const user = userEvent.setup();
  const saving = createDeferred();
  saveSettings.mockReturnValueOnce(saving.promise);
  const onClose = vi.fn();
  const onAfterClose = vi.fn();
  const { rerender } = render(<AppSettings open onClose={onClose} onAfterClose={onAfterClose} />);
  const toggle = screen.getByRole('switch', { name: 'Descriptive Tasks' });
  await waitFor(() => expect(toggle).toBeEnabled());
  await user.click(toggle);
  await user.click(screen.getByRole('button', { name: 'Close settings' }));
  expect(onClose).not.toHaveBeenCalled();
  const backToSettings = vi.fn();
  rerender(
    <AppSettings open visibilityOpen onClose={backToSettings} onAfterClose={onAfterClose} />,
  );
  const saved = { auto_hide_timing: 'off', descriptive_task_modal: true };
  await act(async () => saving.resolve(saved));
  expect(onClose).toHaveBeenCalledOnce();
  expect(backToSettings).not.toHaveBeenCalled();
  rerender(<AppSettings open={false} onClose={onClose} onAfterClose={onAfterClose} />);
  await waitFor(() => expect(onAfterClose).toHaveBeenCalledWith(saved));
});

test('keeps controls usable and shows the latest choices while earlier saves finish', async () => {
  const user = userEvent.setup();
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  const last = Promise.withResolvers();
  saveSettings
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise)
    .mockReturnValueOnce(last.promise);
  const onClose = vi.fn();
  render(<AppSettings open onClose={onClose} />);
  const toggle = screen.getByRole('switch', { name: 'Descriptive Tasks' });
  const timing = screen.getByRole('combobox', { name: /Auto-hide/ });
  await waitFor(() => expect(toggle).toBeEnabled());

  await user.click(toggle);
  expect(timing).not.toHaveAttribute('aria-disabled', 'true');
  await user.click(timing);
  await user.click(screen.getByRole('option', { name: '5 min' }));
  expect(toggle).toBeEnabled();
  await user.click(screen.getByRole('button', { name: 'Close settings' }));
  await user.click(toggle);
  expect(saveSettings).toHaveBeenCalledExactlyOnceWith({ descriptive_task_modal: true });
  expect(toggle).not.toBeChecked();
  expect(timing).toHaveTextContent('5 min');

  await act(async () => first.resolve({ descriptive_task_modal: true, auto_hide_timing: 'off' }));
  expect(saveSettings).toHaveBeenNthCalledWith(2, { auto_hide_timing: '5m' });
  expect(toggle).not.toBeChecked();
  expect(timing).toHaveTextContent('5 min');
  await act(async () => second.reject(new Error('offline')));
  expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t save');
  expect(saveSettings).toHaveBeenNthCalledWith(3, { descriptive_task_modal: false });
  expect(timing).toHaveTextContent('Off');
  expect(toggle).not.toBeChecked();

  await act(async () => last.resolve({ descriptive_task_modal: false, auto_hide_timing: 'off' }));
  expect(onClose).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Close settings' }));
  expect(onClose).toHaveBeenCalledOnce();
});

test('does not send queued account preferences after the session unmounts', async () => {
  const user = userEvent.setup();
  const first = createDeferred();
  saveSettings.mockReturnValueOnce(first.promise);
  const { unmount } = render(<AppSettings open />);
  const toggle = screen.getByRole('switch', { name: 'Descriptive Tasks' });
  await waitFor(() => expect(toggle).toBeEnabled());
  await user.click(toggle);
  await user.click(toggle);
  unmount();
  await act(async () => first.resolve({ descriptive_task_modal: true, auto_hide_timing: 'off' }));
  expect(saveSettings).toHaveBeenCalledExactlyOnceWith({ descriptive_task_modal: true });
});

test('keeps the dialog mounted and moves focus when switching settings views', async () => {
  const { rerender } = render(<AppSettings open visibilityOpen={false} />);
  const dialog = screen.getByRole('dialog', { name: 'Settings' });
  await waitFor(() =>
    expect(screen.getByRole('combobox', { name: /Auto-hide/ })).toHaveTextContent('Off'),
  );
  rerender(<AppSettings open visibilityOpen />);
  expect(screen.getByRole('dialog', { name: 'Board/List Visibility' })).toBe(dialog);
  expect(screen.getByRole('button', { name: 'Back to Settings' })).toHaveFocus();
  rerender(<AppSettings open visibilityOpen={false} />);
  expect(screen.getByRole('dialog', { name: 'Settings' })).toBe(dialog);
  expect(screen.getByRole('button', { name: 'Board/List Visibility' })).toHaveFocus();
  expect(fetchVisibility).toHaveBeenCalledTimes(2);
});
