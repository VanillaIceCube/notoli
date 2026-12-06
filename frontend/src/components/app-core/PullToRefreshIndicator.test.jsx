import { screen } from '@testing-library/react';

import PullToRefreshIndicator from './PullToRefreshIndicator';
import { renderWithProviders } from '../../test-helpers/utils';

describe('PullToRefreshIndicator', () => {
  test('announces the current phase without reserving space', () => {
    const view = renderWithProviders(<PullToRefreshIndicator />);
    const indicator = screen.getByTestId('pull-to-refresh-indicator');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(indicator).toHaveStyle({ height: '0px' });

    view.rerender(<PullToRefreshIndicator isPulling />);
    expect(screen.getByRole('status', { name: 'Pull to refresh' })).toBeInTheDocument();

    view.rerender(<PullToRefreshIndicator isPulling refreshReady />);
    expect(screen.getByRole('status', { name: 'Release to refresh' })).toHaveAttribute(
      'data-ready',
      'true',
    );
    view.rerender(<PullToRefreshIndicator isRefreshing />);
    expect(screen.getByRole('status', { name: 'Refreshing' })).toHaveAttribute(
      'data-refreshing',
      'true',
    );
  });
});
