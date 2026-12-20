import { act, renderHook, waitFor } from '@testing-library/react';
import {
  clearSession,
  getSessionVersion,
  rotateSessionTokens,
  startSession,
} from '../../services/authentication/sessionState';
import { fetchBoards } from '../../services/boards/notoliApiClient';
import useBoardList from './useBoardList';

vi.mock('../../services/boards/notoliApiClient', () => ({ fetchBoards: vi.fn() }));

beforeEach(() => startSession({ access: 'access', refresh: 'refresh' }));
afterAll(() => clearSession());

test('drawer order survives reload, respects membership changes and stays local to the account', async () => {
  startSession({ access: 'access', refresh: 'refresh', username: 'Taylor' });
  const boards = [{ id: 1 }, { id: 2 }, { id: 3 }];
  fetchBoards.mockResolvedValue(boards);
  const { result: first, unmount } = renderHook(useBoardList);
  await waitFor(() => expect(first.current.boards).toEqual(boards));
  expect(first.current.moveBoard(3, 99)).toBe(false);
  act(() => {
    first.current.moveBoard(3, 1);
  });
  unmount();

  const { result: next, unmount: close } = renderHook(useBoardList);
  await waitFor(() => expect(next.current.boards.map((b) => b.id)).toEqual([3, 1, 2]));
  fetchBoards.mockResolvedValueOnce([{ id: 4 }, { id: 2 }, { id: 3 }]);
  await act(() => next.current.retry());
  expect(next.current.boards.map((b) => b.id)).toEqual([3, 2, 4]);
  close();

  startSession({ access: 'other', refresh: 'refresh', username: 'Sam' });
  const { result: other } = renderHook(useBoardList);
  await waitFor(() => expect(other.current.boards).toEqual(boards));
  localStorage.clear();
});

test('drawer order uses the email preference when the session has no username', async () => {
  startSession({ access: 'access', refresh: 'refresh', email: 'reader@example.test' });
  const boards = [{ id: 1 }, { id: 2 }];
  fetchBoards.mockResolvedValueOnce(boards);
  const key = 'notoli:boardOrder:reader@example.test';
  localStorage.setItem(key, '[2, 1]');
  const { result } = renderHook(useBoardList);
  await waitFor(() => expect(result.current.boards).toEqual([boards[1], boards[0]]));
  localStorage.removeItem(key);
});

test('another tab can change the order but cannot add an inaccessible board', async () => {
  startSession({ access: 'access', refresh: 'refresh', username: 'Taylor' });
  const boards = [{ id: 1 }, { id: 2 }];
  fetchBoards.mockResolvedValueOnce(boards);
  const { result } = renderHook(useBoardList);
  await waitFor(() => expect(result.current.boards).toEqual(boards));
  const key = 'notoli:boardOrder:Taylor';
  localStorage.setItem(key, '[2, 99, 2, 1]');
  act(() => window.dispatchEvent(new StorageEvent('storage', { key })));
  expect(result.current.boards).toEqual([boards[1], boards[0]]);
  localStorage.removeItem(key);
  act(() => window.dispatchEvent(new StorageEvent('storage', { key })));
  expect(result.current.boards).toEqual(boards);
});

test('failed storage leaves the visible order unchanged', async () => {
  startSession({ access: 'access', refresh: 'refresh', username: 'Reader' });
  const boards = [{ id: 1 }, { id: 2 }];
  fetchBoards.mockResolvedValueOnce(boards);
  const { result } = renderHook(useBoardList);
  await waitFor(() => expect(result.current.boards).toEqual(boards));
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new Error('Storage unavailable');
  });
  expect(result.current.moveBoard(1, 2)).toBe(false);
  expect(result.current.boards).toEqual(boards);
  write.mockRestore();
});

test('merges a successful add into the first list result', async () => {
  const pending = Promise.withResolvers();
  fetchBoards.mockReturnValueOnce(pending.promise);
  const { result } = renderHook(useBoardList);
  const created = { id: 3, name: 'New' };
  act(() => result.current.updateBoards((boards) => [...boards, created]));
  await act(async () => pending.resolve([{ id: 2, name: 'Existing' }]));
  expect(result.current.boards).toEqual([{ id: 2, name: 'Existing' }, created]);
  expect(result.current.loading).toBe(false);
});

test('a refresh respects newer board renames and deletions', async () => {
  const original = [
    { id: 1, name: 'Old' },
    { id: 2, name: 'Removed' },
  ];
  const pending = Promise.withResolvers();
  fetchBoards.mockResolvedValueOnce(original).mockReturnValueOnce(pending.promise);
  const { result } = renderHook(useBoardList);
  await waitFor(() => expect(result.current.boards).toEqual(original));
  act(() => rotateSessionTokens({ access: 'rotated' }, getSessionVersion(), 'refresh'));
  act(() => {
    result.current.updateBoards((boards) =>
      boards.map((board) => (board.id === 1 ? { ...board, name: 'Renamed' } : board)),
    );
    result.current.updateBoards((boards) => boards.filter((board) => board.id !== 2));
  });
  await act(async () => pending.resolve(original));
  expect(result.current.boards).toEqual([{ id: 1, name: 'Renamed' }]);
});
