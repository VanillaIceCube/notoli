import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test-helpers/utils';
import BoardShareDialog from './BoardShareDialog';
import {
  addBoardCollaborator,
  removeBoardCollaborator,
} from '../../services/boards/notoliApiClient';
vi.mock('../../services/boards/notoliApiClient', () => ({
  addBoardCollaborator: vi.fn(),
  removeBoardCollaborator: vi.fn(),
}));
const board = {
  id: 4,
  name: 'Home',
  owner_details: {
    id: 1,
    username: 'owner',
    email: 'owner@example.com',
    display_name: 'Owner User',
  },
  collaborators_details: [
    {
      id: 2,
      username: 'collab',
      email: 'collab@example.com',
      display_name: 'Collaborator User',
    },
  ],
};
function renderDialog(props = {}) {
  return renderWithProviders(
    <BoardShareDialog open board={board} onClose={vi.fn()} onBoardUpdated={vi.fn()} {...props} />,
  );
}
describe('BoardShareDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    sessionStorage.setItem('username', 'owner');
    sessionStorage.setItem('email', 'owner@example.com');
  });
  test('renders owner and collaborator access rows', () => {
    renderDialog();
    expect(screen.getByText('Owner User')).toBeInTheDocument();
    expect(screen.getByText('Collaborator User')).toBeInTheDocument();
    expect(screen.getByText('Owner')).toBeInTheDocument();
    expect(screen.getByText('Collaborator')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove Owner User' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Collaborator User' })).toBeEnabled();
  });
  test('does not flash an empty access message after the selected board is cleared', () => {
    renderDialog({
      open: false,
      board: null,
    });
    expect(screen.queryByText('No people have access yet.')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  test('allows the owner to add a collaborator', async () => {
    const updatedBoard = {
      ...board,
      collaborators_details: [
        ...board.collaborators_details,
        {
          id: 3,
          username: 'newuser',
          display_name: 'Riley',
          email: 'new@example.com',
        },
      ],
    };
    const onBoardUpdated = vi.fn();
    addBoardCollaborator.mockResolvedValueOnce(updatedBoard);
    renderDialog({
      onBoardUpdated,
    });
    await userEvent.type(screen.getByLabelText('Username or email address'), 'newuser');
    await userEvent.click(
      screen.getByRole('button', {
        name: /add/i,
      }),
    );
    await waitFor(() => {
      expect(addBoardCollaborator).toHaveBeenCalledWith(4, {
        identifier: 'newuser',
      });
    });
    expect(onBoardUpdated).toHaveBeenCalledWith(updatedBoard);
    const dialog = within(screen.getByRole('dialog'));
    const alert = await dialog.findByRole('alert');
    expect(alert).toHaveTextContent('Riley now has access.');
    const field = dialog.getByLabelText('Username or email address');
    await userEvent.click(field);
    await userEvent.tab();
    expect(within(alert).getByRole('button', { name: 'Close' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(dialog.queryByRole('alert')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Username or email address')).toHaveValue('');
  });
  test('retries a failed invitation with the original identifier', async () => {
    addBoardCollaborator.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(board);
    renderDialog({ onBoardUpdated: vi.fn() });
    const field = screen.getByLabelText('Username or email address');
    await userEvent.type(field, 'Riley{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Offline');
    expect(field).toHaveValue('Riley');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(addBoardCollaborator).toHaveBeenLastCalledWith(4, { identifier: 'Riley' });
    expect(field).toHaveValue('');
    expect(screen.getByRole('alert')).toHaveTextContent('Riley now has access.');
  });
  test('shows an error instead of adding duplicate collaborators', async () => {
    renderDialog();
    await userEvent.type(screen.getByLabelText('Username or email address'), 'collab');
    await userEvent.click(
      screen.getByRole('button', {
        name: /add/i,
      }),
    );
    expect(addBoardCollaborator).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Collaborator User already has access.');
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText('Username or email address'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  test('shows an ambiguous identity error without updating board access', async () => {
    const message =
      'That username or email matches multiple accounts. Use an unambiguous username or email.';
    const onBoardUpdated = vi.fn();
    addBoardCollaborator.mockRejectedValueOnce(new Error(message));
    renderDialog({
      onBoardUpdated,
    });
    await userEvent.type(
      screen.getByLabelText('Username or email address'),
      'ambiguous@example.com',
    );
    await userEvent.click(
      screen.getByRole('button', {
        name: /add/i,
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Username or email address')).toHaveValue('ambiguous@example.com');
    expect(onBoardUpdated).not.toHaveBeenCalled();
  });
  test('allows the owner to remove a collaborator', async () => {
    const updatedBoard = {
      ...board,
      collaborators_details: [],
    };
    const onBoardUpdated = vi.fn();
    removeBoardCollaborator.mockResolvedValueOnce(updatedBoard);
    renderDialog({
      onBoardUpdated,
    });
    await userEvent.click(
      screen.getByRole('button', {
        name: /remove collaborator user/i,
      }),
    );
    await waitFor(() => {
      expect(removeBoardCollaborator).toHaveBeenCalledWith(4, 2);
    });
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent(
      'Collaborator User’s access was removed.',
    );
    expect(onBoardUpdated).toHaveBeenCalledWith(updatedBoard);
  });
  test('retries removal on the affected row without losing the invitation draft', async () => {
    const user = userEvent.setup();
    const onBoardUpdated = vi.fn();
    const alex = { id: 3, username: 'Alex', email: 'alex@example.com' };
    const updated = { ...board, collaborators_details: [alex] };
    removeBoardCollaborator
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(updated);
    renderDialog({
      board: { ...board, collaborators_details: [...board.collaborators_details, alex] },
      onBoardUpdated,
    });
    const invite = screen.getByLabelText('Username or email address');
    await user.type(invite, 'Rile');
    await user.click(screen.getByRole('button', { name: 'Remove Collaborator User' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Couldn’t remove Collaborator User.',
    );
    expect(onBoardUpdated).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Remove Alex' })).toBeEnabled();
    await user.type(invite, 'y');
    await user.click(screen.getByRole('button', { name: 'Retry removing Collaborator User' }));
    expect(removeBoardCollaborator.mock.calls).toEqual([
      [4, 2],
      [4, 2],
    ]);
    expect(onBoardUpdated).toHaveBeenCalledWith(updated);
    expect(screen.queryByText('Couldn’t remove Collaborator User.')).not.toBeInTheDocument();
    expect(screen.getByText('Collaborator User’s access was removed.')).toBeInTheDocument();
    expect(invite).toHaveValue('Riley');
  });

  test('renders read-only access for non-owners without sharing controls', () => {
    sessionStorage.setItem('username', 'collab');
    sessionStorage.setItem('email', 'collab@example.com');
    renderDialog();
    expect(screen.getByText('Sharing is read-only for collaborators.')).toBeInTheDocument();
    expect(screen.queryByText('Invite a collaborator')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Username or email address')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: /add/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: /remove collaborator user/i,
      }),
    ).not.toBeInTheDocument();
  });
});
