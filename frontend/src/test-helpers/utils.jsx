import { SnackbarProvider } from '../components/app-core/AppSnackbar';
import { CssBaseline } from '@mui/material';
import appTheme from '../theme';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { MemoryRouter } from 'react-router';

// Shared test setup: disable MUI ripples (act warnings).
const testTheme = createTheme(appTheme, {
  components: {
    MuiButtonBase: {
      defaultProps: {
        disableRipple: true,
      },
    },
  },
});

export function renderWithProviders(ui, { routeEntries = ['/'], ...renderOptions } = {}) {
  function Providers({ children }) {
    return (
      <ThemeProvider theme={testTheme}>
        <CssBaseline />
        <SnackbarProvider>
          <MemoryRouter initialEntries={routeEntries}>{children}</MemoryRouter>
        </SnackbarProvider>
      </ThemeProvider>
    );
  }
  return render(ui, { wrapper: Providers, ...renderOptions });
}

export function createDeferred() {
  let resolve;
  const promise = new Promise((resolver) => {
    resolve = resolver;
  });
  return { promise, resolve };
}

export async function moveFirstRowDown() {
  // jsdom has no layout. Give the keyboard sensor distinct drop targets.
  const bounds = screen
    .getAllByTestId(/-sortable-row-/)
    .map((row, index) =>
      vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, index * 48, 320, 48)),
    );
  try {
    const handle = screen.getAllByRole('button', { name: /^Drag / })[0];
    handle.focus();
    await userEvent.keyboard('[Space]');
    await waitFor(() => expect(handle).toHaveAttribute('aria-pressed', 'true'));
    await userEvent.keyboard('[ArrowDown][Space]');
  } finally {
    bounds.forEach((spy) => spy.mockRestore());
  }
}

export async function waitForLoadingToFinish() {
  await waitFor(() => {
    expect(document.body.textContent || '').not.toMatch(/loading/i);
  });
}
