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
const setDrawerOpen = vi.fn();
function RedirectWithBoards() {
  const boardList = useBoardList();
  return <BoardHomeRedirect setDrawerOpen={setDrawerOpen} boardList={boardList} />;
}
function SessionRedirect() {
  const { version } = useSession();
  return <RedirectWithBoards key={version} />;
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
  test('waits without a boards page and opens the drawer when there are no boards', async () => {
    const pending = createDeferred();
    fetchBoards.mockReturnValueOnce(pending.promise);
    renderWithProviders(<SessionRedirect />);
    expect(screen.queryByRole('main')).not.toBeInTheDocument();
    expect(setDrawerOpen).not.toHaveBeenCalledWith(true);
    await act(async () => pending.resolve([]));
    expect(setDrawerOpen).toHaveBeenCalledWith(true);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test.each([new Error('HTTP 500'), new TypeError('Failed to fetch')])(
    'opens the drawer to recover from %s',
    async (error) => {
      fetchBoards.mockRejectedValueOnce(error);
      renderWithProviders(<SessionRedirect />);
      await waitFor(() => expect(setDrawerOpen).toHaveBeenCalledWith(true));
      expect(screen.queryByRole('main')).not.toBeInTheDocument();
      expect(mockNavigate).not.toHaveBeenCalled();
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
