import { render, screen } from '@testing-library/react';
import { collectRowStartPixels } from './layout';

test('accounts for nested row gaps and dividers in normal and reorder layouts', () => {
  render(
    <div data-testid="list" style={{ gap: '7.5px' }}>
      <div style={{ gap: '4px' }}>
        <div data-testid="task-row-10" />
        <hr className="MuiDivider-root" />
      </div>
      <div data-testid="task-reorder-row-11" />
      <div data-testid="task-row-12" />
    </div>,
  );
  expect(
    collectRowStartPixels(screen.getByTestId('list'), [
      'task-row-10',
      'task-reorder-row-11',
      'task-row-12',
      'task-row-99',
    ]),
  ).toEqual({ 'task-row-10': 0, 'task-reorder-row-11': 55.5, 'task-row-12': 105 });
});

test('counts unselected lists and treats a wrapper without a gap as contiguous', () => {
  render(
    <div data-testid="list">
      <div data-testid="list-row-1" />
      <div data-testid="list-reorder-row-2" />
    </div>,
  );
  expect(collectRowStartPixels(screen.getByTestId('list'), ['list-reorder-row-2'])).toEqual({
    'list-reorder-row-2': 42,
  });
});
