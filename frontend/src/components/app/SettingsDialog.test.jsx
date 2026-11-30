import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsDialog from './SettingsDialog';
import {
  fetchSettings,
  fetchVisibility,
  saveAutoHideTiming,
} from '../../services/boards/notoliApiClient';

vi.mock('../../services/boards/notoliApiClient', () => ({
  fetchSettings: vi.fn(),
  fetchVisibility: vi.fn(),
  saveAutoHideTiming: vi.fn(),
}));

beforeEach(() => {
  vi.resetAllMocks();
  fetchVisibility.mockResolvedValue({ boards: [], lists: [] });
  fetchSettings.mockResolvedValue({ auto_hide_timing: 'off' });
  saveAutoHideTiming.mockImplementation(async (timing) => ({ auto_hide_timing: timing }));
});

test('loads the saved timing on open, saves a new choice, and reads it again on reopen', async () => {
  const user = userEvent.setup();
  const onClose = vi.fn();
  const onOpenVisibility = vi.fn();
  const { rerender } = render(
    <SettingsDialog open onClose={onClose} onOpenVisibility={onOpenVisibility} />,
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
  expect(saveAutoHideTiming).toHaveBeenCalledWith('24h');
  await user.click(screen.getByRole('button', { name: 'Close settings' }));
  expect(onClose).toHaveBeenCalledOnce();
  rerender(<SettingsDialog open={false} onClose={onClose} />);
  fetchSettings.mockResolvedValue({ auto_hide_timing: '5m' });
  rerender(<SettingsDialog open onClose={onClose} />);
  await waitFor(() => expect(timing).toHaveTextContent('5 min'));
});

test('allows retry after load failure and restores the saved option after a failed change', async () => {
  const user = userEvent.setup();
  fetchSettings.mockRejectedValueOnce(new Error('offline'));
  saveAutoHideTiming.mockRejectedValueOnce(new Error('offline'));
  render(<SettingsDialog open onClose={vi.fn()} />);
  await user.click(await screen.findByRole('button', { name: 'Retry' }));
  const timing = screen.getByRole('combobox', { name: /Auto-hide/ });
  await waitFor(() => expect(timing).toBeEnabled());
  await user.click(timing);
  await user.click(screen.getByRole('option', { name: 'Immediately' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save');
  expect(timing).toHaveTextContent('Off');
});

test('keeps the dialog mounted and moves focus when switching settings views', async () => {
  const { rerender } = render(<SettingsDialog open visibilityOpen={false} />);
  const dialog = screen.getByRole('dialog', { name: 'Settings' });
  await waitFor(() => expect(screen.getByRole('combobox')).toHaveTextContent('Off'));
  rerender(<SettingsDialog open visibilityOpen />);
  expect(screen.getByRole('dialog', { name: 'Board/List Visibility' })).toBe(dialog);
  expect(screen.getByRole('button', { name: 'Back to Settings' })).toHaveFocus();
  rerender(<SettingsDialog open visibilityOpen={false} />);
  expect(screen.getByRole('dialog', { name: 'Settings' })).toBe(dialog);
  expect(screen.getByRole('button', { name: 'Board/List Visibility' })).toHaveFocus();
  expect(fetchVisibility).toHaveBeenCalledTimes(2);
});
