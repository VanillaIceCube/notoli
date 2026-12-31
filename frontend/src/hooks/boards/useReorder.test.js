import { useState } from 'react';
import { act, renderHook } from '@testing-library/react';
import { clearSession, startSession } from '../../services/authentication/sessionState';
import useReorder from './useReorder';

beforeEach(() => startSession({ access: 'initial', refresh: 'refresh' }));
afterAll(() => clearSession());

const original = [{ id: 10 }, { id: 11 }];
const swapped = [original[1], original[0]];

function renderReorder(save) {
  return renderHook(
    ({ collectionId, active }) => {
      const [rows, setRows] = useState(original);
      const [error, setError] = useState(null);
      const drop = useReorder({ active, collectionId, rows, setRows, setError, save });
      return { rows, error, drop };
    },
    { initialProps: { active: true, collectionId: '1' } },
  );
}

function swapRows(result) {
  act(() => {
    const [active, over] = result.current.rows;
    result.current.drop({ active, over });
  });
}

test('inactive pages, canceled drops and unchanged positions leave the order alone', () => {
  const save = vi.fn();
  const { result, rerender } = renderReorder(save);
  const [active] = result.current.rows;
  act(() => {
    result.current.drop({ active, over: null });
    result.current.drop({ active, over: active });
    result.current.drop({ active, over: { id: 99 } });
  });
  rerender({ active: false, collectionId: '1' });
  swapRows(result);
  expect(save).not.toHaveBeenCalled();
  expect(result.current.rows).toEqual(original);
});

test.each(['success', 'failure'])('a late %s cannot overwrite a newer drop', async (outcome) => {
  const first = Promise.withResolvers();
  const latest = Promise.withResolvers();
  const save = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(latest.promise);
  const { result } = renderReorder(save);
  swapRows(result);
  expect(result.current.rows).toEqual(swapped);
  swapRows(result);
  expect(result.current.rows).toEqual(original);
  expect(save).toHaveBeenCalledTimes(1);
  await act(async () => {
    if (outcome === 'success') first.resolve(swapped);
    else first.reject(new Error('Earlier failure'));
  });
  expect(save).toHaveBeenLastCalledWith('1', [10, 11]);
  expect(result.current.rows).toEqual(original);
  expect(result.current.error).toBeNull();
  await act(async () => latest.resolve(original));
  expect(result.current.rows).toEqual(original);
});

test.each([true, false])(
  'a failed drop restores the last saved order and allows retry (first saved = %s)',
  async (accepted) => {
    const first = Promise.withResolvers();
    const save = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockRejectedValueOnce(new Error('Save failed'));
    const { result } = renderReorder(save);
    swapRows(result);
    swapRows(result);
    await act(async () => {
      if (accepted) first.resolve(swapped);
      else first.reject(new Error('Earlier failure'));
    });
    expect(result.current.rows).toEqual(accepted ? swapped : original);
    expect(result.current.error).toBe('Save failed');
    const retry = accepted ? original : swapped;
    save.mockResolvedValueOnce(retry);
    const [active, over] = result.current.rows;
    await act(() => result.current.drop({ active, over }));
    expect(save).toHaveBeenLastCalledWith(
      '1',
      retry.map((row) => row.id),
    );
    expect(result.current.rows).toEqual(retry);
    expect(result.current.error).toBeNull();
  },
);

test.each([
  ['navigation', 'success'],
  ['navigation', 'failure'],
  ['account replacement', 'success'],
  ['account replacement', 'failure'],
])('%s cancels queued writes on late %s', async (change, outcome) => {
  const pending = Promise.withResolvers();
  const save = vi.fn().mockReturnValueOnce(pending.promise);
  const { result, rerender } = renderReorder(save);
  swapRows(result);
  swapRows(result);
  if (change === 'navigation') rerender({ active: true, collectionId: '2' });
  else act(() => startSession({ access: 'other', refresh: 'new' }));
  await act(async () => {
    if (outcome === 'success') pending.resolve(swapped);
    else pending.reject(new Error('Old session'));
  });
  expect(save).toHaveBeenCalledTimes(1);
  expect(result.current.rows).toEqual(original);
  expect(result.current.error).toBeNull();
});
