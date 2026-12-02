import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fetchVisibility, saveVisibility } from '../../services/boards/notoliApiClient';
import SettingsDialog from './SettingsDialog';
import VisibilitySettings from './VisibilitySettings';

vi.mock('../../services/boards/notoliApiClient', () => ({
  fetchSettings: vi.fn(async () => ({ auto_hide_timing: 'off' })),
  fetchVisibility: vi.fn(),
  saveVisibility: vi.fn(),
}));

test('saves switches without state labels and preserves list choices when restoring a board', async () => {
  const user = userEvent.setup();
  const board = { id: 1, name: 'Studio', visible: true, board_id: 1 };
  fetchVisibility.mockResolvedValue({
    boards: [board],
    lists: [
      { id: 1, board_id: 1, name: 'Ideas', visible: false },
      { id: 2, board_id: 1, name: 'Notes', visible: true },
    ],
  });
  saveVisibility.mockImplementation(async (_kind, _id, visible) => ({ ...board, visible }));
  const onClose = vi.fn();
  render(<SettingsDialog open visibilityOpen onClose={onClose} onVisibilityChange={vi.fn()} />);
  expect(screen.getByRole('dialog', { name: 'Board/List Visibility' })).toBeVisible();
  const toggle = await screen.findByRole('switch', { name: 'Show board Studio' });
  const list = screen.getByRole('switch', { name: 'Show list Ideas' });
  const notes = screen.getByRole('switch', { name: 'Show list Notes' });
  expect(screen.queryByText(/^(shown|hidden)$/i)).not.toBeInTheDocument();
  await user.click(toggle);
  expect(saveVisibility).toHaveBeenCalledWith('board', 1, false);
  await waitFor(() => expect(list).toBeDisabled());
  expect(list).not.toBeChecked();
  expect(notes).toBeDisabled();
  expect(notes).not.toBeChecked();
  await user.click(toggle);
  await waitFor(() => expect(list).toBeEnabled());
  expect(list).not.toBeChecked();
  expect(notes).toBeEnabled();
  expect(notes).toBeChecked();
  saveVisibility.mockRejectedValueOnce(new Error('Offline'));
  await user.click(list);
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save');
  expect(list).not.toBeChecked();
  await user.keyboard('{Escape}');
  expect(onClose).toHaveBeenCalledOnce();
});

test('keeps other switches interactive while one visibility preference is saving', async () => {
  const user = userEvent.setup();
  const first = { id: 1, name: 'Ideas', board_id: 1, visible: false };
  const second = { id: 2, name: 'Notes', board_id: 1, visible: true };
  fetchVisibility.mockResolvedValue({
    boards: [{ id: 1, name: 'Studio', visible: true }],
    lists: [first, second],
  });
  const slowSave = Promise.withResolvers();
  saveVisibility
    .mockReturnValueOnce(slowSave.promise)
    .mockResolvedValueOnce({ ...second, visible: false });
  const onChange = vi.fn();
  render(<VisibilitySettings active onChange={onChange} />);
  const ideas = await screen.findByRole('switch', { name: 'Show list Ideas' });
  const notes = screen.getByRole('switch', { name: 'Show list Notes' });
  await user.click(ideas);
  expect(ideas).toBeChecked();
  expect(notes).toBeEnabled();
  await user.click(notes);
  await waitFor(() => expect(onChange).toHaveBeenCalledWith('list', { ...second, visible: false }));
  await act(async () => slowSave.reject(new Error('Offline')));
  expect(ideas).not.toBeChecked();
  expect(notes).not.toBeChecked();
});

test('can restore a list hidden elsewhere after returning to Settings', async () => {
  const user = userEvent.setup();
  const board = { id: 1, name: 'Studio', visible: true };
  const list = { id: 2, name: 'Notes', board_id: 1, visible: true };
  fetchVisibility.mockImplementation(async () => ({ boards: [board], lists: [{ ...list }] }));
  saveVisibility.mockImplementation(async (_kind, _id, visible) => ({ ...list, visible }));
  const settings = (active) => (
    <SettingsDialog open visibilityOpen={active} onVisibilityChange={vi.fn()} />
  );
  const { rerender } = render(settings(true));
  const name = 'Show list Notes';
  expect(await screen.findByRole('switch', { name })).toBeChecked();
  rerender(settings(false));
  // The list menu or MCP can change the saved preference while this view is inactive.
  list.visible = false;
  rerender(settings(true));
  const toggle = await screen.findByRole('switch', { name });
  await waitFor(() => expect(toggle).not.toBeChecked());
  await user.click(toggle);
  expect(saveVisibility).toHaveBeenCalledWith('list', list.id, true);
  await waitFor(() => expect(toggle).toBeChecked());
});

test('a delayed refresh cannot overwrite a newer switch save', async () => {
  const user = userEvent.setup();
  const board = { id: 1, name: 'Studio', visible: true };
  const original = { boards: [board], lists: [] };
  const hidden = { ...board, visible: false };
  const slowRead = Promise.withResolvers();
  fetchVisibility
    .mockResolvedValueOnce(original)
    .mockReturnValueOnce(slowRead.promise)
    .mockResolvedValueOnce({ boards: [hidden], lists: [] });
  saveVisibility.mockResolvedValueOnce(hidden);
  const onChange = vi.fn();
  const settings = (active) => (
    <SettingsDialog open visibilityOpen={active} onVisibilityChange={onChange} />
  );
  const { rerender } = render(settings(true));
  const name = 'Show board Studio';
  expect(await screen.findByRole('switch', { name })).toBeChecked();
  rerender(settings(false));
  rerender(settings(true));
  const toggle = screen.getByRole('switch', { name });
  await user.click(toggle);
  await waitFor(() => expect(onChange).toHaveBeenCalledWith('board', hidden));
  await act(async () => slowRead.resolve(original));
  expect(toggle).not.toBeChecked();
});
