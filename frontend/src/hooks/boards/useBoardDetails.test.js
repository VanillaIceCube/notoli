import { act, renderHook, waitFor } from '@testing-library/react';
import { fetchBoard } from '../../services/boards/notoliApiClient';
import useBoardDetails from './useBoardDetails';

vi.mock('../../services/boards/notoliApiClient', () => ({ fetchBoard: vi.fn() }));

test('keeps the board name but disables assignments if refreshing members fails', async () => {
  const members = [{ id: 8, display_name: 'Maya Lane' }];
  fetchBoard
    .mockResolvedValueOnce({ name: 'Studio', eligible_assignees: members })
    .mockRejectedValueOnce(new Error('Offline'));
  const { result } = renderHook(() => useBoardDetails('2'));
  await waitFor(() => expect(result.current.roster.members).toEqual(members));
  act(() => result.current.refresh());
  await waitFor(() => expect(result.current.roster.error).toBe('Offline'));
  expect(result.current.roster.members).toBeNull();
  expect(result.current.board.name).toBe('Studio');
});
