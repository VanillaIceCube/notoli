/* eslint-disable testing-library/no-node-access -- Assert the surrounding paper/wrapper do not add a second displacement. */
import { screen } from '@testing-library/react';

import BoardPageShell, { BoardRowAction } from './BoardPageShell';
import { renderWithProviders } from '../../test-helpers/utils';

function renderShell(props = {}) {
  return renderWithProviders(
    <BoardPageShell
      title="Board"
      loading={false}
      error={null}
      isPulling={false}
      refreshReady={false}
      isRefreshing={false}
      {...props}
    >
      {props.children ?? <div>Rows go here</div>}
    </BoardPageShell>,
  );
}

describe('BoardPageShell', () => {
  test.runIf(import.meta.env.MODE === 'phone')(
    'phone board spacing keeps the full tap target flush with the paper edge',
    () => {
      renderShell({ children: <BoardRowAction>Add list</BoardRowAction> });
      const add = screen.getByRole('button', { name: 'Add list' });
      const button = add.getBoundingClientRect();
      const paper = add.closest('.MuiPaper-root').getBoundingClientRect();
      expect(button.height).toBeGreaterThanOrEqual(48);
      expect(paper.bottom).toBeCloseTo(button.bottom);
    },
  );
  test('the ready indicator takes no layout space', () => {
    renderShell({ isPulling: true, refreshReady: true });
    const indicator = screen.getByTestId('pull-to-refresh-indicator');
    expect(indicator).toHaveStyle({ height: '0px' });
    expect(indicator.parentElement).not.toHaveStyle({ transform: 'translateY(32px)' });
    expect(indicator.closest('.MuiPaper-root')).toHaveStyle({ paddingBottom: '0px' });
  });
  test('when ready, it renders the title and child content', () => {
    renderShell();

    expect(screen.getByRole('heading', { level: 1, name: 'Board' })).toBeVisible();
    expect(screen.getByText('Rows go here')).toBeInTheDocument();
  });

  test('when loading, it shows loading and hides child content', () => {
    renderShell({ loading: true });

    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    expect(screen.queryByText('Rows go here')).not.toBeInTheDocument();
  });

  test('when refreshing existing content, it keeps child content visible', () => {
    renderShell({ loading: true, hasContent: true });

    expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
    expect(screen.getByText('Rows go here')).toBeInTheDocument();
  });

  test('refreshing an empty page retains its empty state instead of flashing initial loading', () => {
    renderShell({ loading: true, isRefreshing: true });
    expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
    expect(screen.getByText('Rows go here')).toBeInTheDocument();
  });

  test('when content is loaded while the title is pending, it reserves title height', () => {
    renderShell({ title: '', fallbackTitle: 'Board lists', loading: true, hasContent: true });

    expect(screen.getByRole('heading', { level: 1, name: 'Board lists' })).toHaveStyle({
      'min-height': '42px',
    });
    expect(screen.getByText('Rows go here')).toBeInTheDocument();
  });

  test('when an error exists, it shows the error and hides child content', () => {
    renderShell({ error: 'Couldn’t load lists.' });

    expect(screen.getByText('Couldn’t load lists.')).toBeInTheDocument();
    expect(screen.queryByText('Rows go here')).not.toBeInTheDocument();
  });

  test('when refreshing existing content fails, it shows the error and keeps child content visible', () => {
    renderShell({ error: 'Couldn’t load lists.', hasContent: true });

    expect(screen.getByText('Couldn’t load lists.')).toBeInTheDocument();
    expect(screen.getByText('Rows go here')).toBeInTheDocument();
  });
});
