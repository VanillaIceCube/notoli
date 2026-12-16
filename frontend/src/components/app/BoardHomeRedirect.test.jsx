import userEvent from '@testing-library/user-event';
import useBoardList from '../../hooks/boards/useBoardList';
import useSession from '../../hooks/authentication/useSession';
import { startSession } from '../../services/authentication/sessionState';
import { act, screen, waitFor } from '@testing-library/react';
import { createDeferred, renderWithProviders } from '../../test-helpers/utils';
import BoardHomeRedirect from './BoardHomeRedirect';
import { fetchBoards } from '../../services/boards/notoliApiClient';
import { useNavigate } from 'react-router';
vi.mock('react-router', async () => ({
  ...(await vi.importActual('react-router')),
  useNavigate: vi.fn(),
}));
vi.mock('../../services/boards/notoliApiClient', () => ({
  fetchBoards: vi.fn(),
}));
function RedirectWithBoards(props) {
  const boardList = useBoardList();
  return <BoardHomeRedirect {...props} boardList={boardList} />;
}
function SessionRedirect(props) {
  const { version } = useSession();
  return <RedirectWithBoards key={version} {...props} />;
}
describe('BoardHomeRedirect', () => {
  const mockNavigate = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    sessionStorage.setItem('accessToken', 'token');
    sessionStorage.setItem('username', 'test_email');
    useNavigate.mockReturnValue(mockNavigate);
  });
  test('redirects to the remembered accessible board', async () => {
    localStorage.setItem(
      'notoli:lastBoardByUser',
      JSON.stringify({
        test_email: '12',
      }),
    );
    fetchBoards.mockResolvedValueOnce([
      {
        id: 3,
      },
      {
        id: 12,
      },
    ]);
    renderWithProviders(<SessionRedirect />);
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/board/12', {
        replace: true,
      });
    });
  });
  test('falls back to the first accessible board', async () => {
    localStorage.setItem(
      'notoli:lastBoardByUser',
      JSON.stringify({
        test_email: '99',
      }),
    );
    fetchBoards.mockResolvedValueOnce([
      {
        id: 7,
      },
      {
        id: 3,
      },
    ]);
    renderWithProviders(<SessionRedirect />);
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/board/3', {
        replace: true,
      });
    });
  });
  test('stays home when the account has no boards', async () => {
    const pending = createDeferred();
    fetchBoards.mockReturnValueOnce(pending.promise);
    renderWithProviders(<SessionRedirect />);
    await act(async () => pending.resolve([]));

    expect(fetchBoards).toHaveBeenCalledOnce();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByText('No boards in your view.')).toBeVisible();
  });

  test.each([new Error('HTTP 500'), new TypeError('Failed to fetch')])(
    'recovers on the home page after %s',
    async (error) => {
      fetchBoards.mockRejectedValueOnce(error).mockResolvedValueOnce([{ id: 5 }, { id: 12 }]);
      localStorage.setItem('notoli:lastBoardByUser', JSON.stringify({ test_email: '12' }));
      renderWithProviders(<SessionRedirect />);
      expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load boards.');
      expect(screen.queryByText('No boards in your view.')).not.toBeInTheDocument();
      expect(mockNavigate).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
      await waitFor(() =>
        expect(mockNavigate).toHaveBeenCalledWith('/board/12', { replace: true }),
      );
      expect(fetchBoards).toHaveBeenCalledTimes(2);
    },
  );

  test('leaving home cancels the pending board redirect', async () => {
    const pending = createDeferred();
    fetchBoards.mockReturnValueOnce(pending.promise);
    const { unmount } = renderWithProviders(<SessionRedirect />);
    unmount();

    await act(async () => pending.resolve([{ id: 3 }]));

    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

test('ignores a previous account board lookup when selecting the new account home', async () => {
  let finish;
  const navigate = vi.fn();
  useNavigate.mockReturnValue(navigate);
  startSession({ access: 'a', refresh: 'r' });
  fetchBoards
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    )
    .mockResolvedValue([{ id: 12 }]);
  renderWithProviders(<SessionRedirect />);
  act(() => startSession({ access: 'new', refresh: 'new-r' }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith('/board/12', { replace: true }));
  await act(async () => {
    finish([{ id: 1 }]);
  });
  expect(navigate).not.toHaveBeenCalledWith('/board/1', expect.anything());
});
