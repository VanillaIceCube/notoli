import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsDialog from './SettingsDialog';

test('opens with auto-hide off and remembers the preview choice when reopened', async () => {
  const user = userEvent.setup();
  const onClose = vi.fn();
  const { rerender } = render(<SettingsDialog open onClose={onClose} />);
  const timing = screen.getByRole('combobox', { name: /Auto-hide/ });
  expect(timing).toHaveTextContent('Off');
  expect(timing).toHaveAccessibleDescription('After completion');
  await user.click(timing);
  expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
    'Off',
    'Right away',
    '5 min',
    '24 hr',
  ]);
  await user.click(screen.getByRole('option', { name: '24 hr' }));
  await user.click(screen.getByRole('button', { name: 'Close settings' }));
  expect(onClose).toHaveBeenCalledOnce();
  rerender(<SettingsDialog open={false} onClose={onClose} />);
  rerender(<SettingsDialog open onClose={onClose} />);
  expect(screen.getByRole('combobox', { name: /Auto-hide/ })).toHaveTextContent('24 hr');
});
