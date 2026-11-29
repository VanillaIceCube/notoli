import { act, renderHook } from '@testing-library/react';
import useVisibleTasks from './useVisibleTasks';

test.each([
  ['5m', 300_000],
  ['24h', 86_400_000],
])('hides at the %s deadline with the list open', (timing, delay) => {
  vi.useFakeTimers();
  try {
    const completed = { id: 1, status: 'Complete', completed_at: new Date().toISOString() };
    const open = { id: 2, status: 'In Progress', completed_at: null };
    const tasks = [completed, open];
    const { result, rerender } = renderHook((value) => useVisibleTasks(tasks, value), {
      initialProps: timing,
    });
    act(() => vi.advanceTimersByTime(delay - 1));
    expect(result.current).toEqual(tasks);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toEqual([open]);
    rerender('off');
    expect(result.current).toEqual(tasks);
  } finally {
    vi.useRealTimers();
  }
});
