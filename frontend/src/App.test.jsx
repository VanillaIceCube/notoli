import App from './App';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { Link, MemoryRouter } from 'react-router';
vi.mock('react-router', async () => ({
  ...(await vi.importActual('react-router')),
  BrowserRouter: ({ children }) => <>{children}</>,
}));
vi.mock('./components/app-core/AuthenticatedRoute', () => ({
  default: ({ children }) => {
    const token = globalThis.sessionStorage?.getItem('accessToken');
    if (!token) {
      return <div>LoginRedirect</div>;
    }
    return <div>{children}</div>;
  },
}));
vi.mock('./components/app-core/AppHeader', () => ({
  default: ({ setDrawerOpen }) => (
    <button type="button" onClick={() => setDrawerOpen((prev) => !prev)}>
      ToggleDrawer
    </button>
  ),
}));
vi.mock('./components/app/BoardNavigationDrawer', () => ({
  default: ({ open }) => <div data-testid="drawer">{open ? 'DrawerOpen' : 'DrawerClosed'}</div>,
}));
vi.mock('./pages/authentication/Login', () => ({
  default: ({ showSnackbar }) => (
    <button type="button" onClick={() => showSnackbar('success', 'login ok')}>
      LoginPage
    </button>
  ),
}));
vi.mock('./pages/authentication/Register', () => ({
  default: () => <div>RegisterPage</div>,
}));
vi.mock('./pages/authentication/ForgotPassword', () => ({
  default: () => <div>ForgotPasswordPage</div>,
}));
vi.mock('./pages/authentication/ResetPassword', () => ({
  default: () => <div>ResetPasswordPage</div>,
}));
vi.mock('./components/app/BoardHomeRedirect', () => ({
  default: () => <div>BoardHomeRedirect</div>,
}));
vi.mock('./pages/boards/BoardListsPage', async () => {
  const { useNavigate } = await import('react-router');
  return {
    default: function MockBoardListsPage({ active, paperRef }) {
      const navigate = useNavigate();
      return (
        <div ref={paperRef} data-testid={active ? 'active-board-page' : 'hidden-board-page'}>
          <button type="button" onClick={() => navigate('/board/1/list/2')}>
            OpenList
          </button>
          <button type="button" onClick={() => navigate(-1)}>
            Back
          </button>
          BoardListsPage
        </div>
      );
    },
  };
});
vi.mock('./pages/boards/ListTasksPage', async () => {
  const React = await import('react');
  return {
    default: function MockListTasksPage({ active, onPageReady, paperRef }) {
      React.useEffect(() => {
        globalThis.__notoliListPageReady = onPageReady;
        if (globalThis.__notoliAutoReady) {
          globalThis.__notoliReadyCalls = (globalThis.__notoliReadyCalls ?? 0) + 1;
          if (globalThis.__notoliReadyCalls > 10) {
            throw new Error('Page readiness keeps rerendering an already active route');
          }
          onPageReady();
        }
        return () => {
          delete globalThis.__notoliListPageReady;
        };
      }, [onPageReady]);
      return (
        <div ref={paperRef} data-testid={active ? 'active-list-page' : 'hidden-list-page'}>
          ListTasksPage
        </div>
      );
    },
  };
});
const testTheme = createTheme();
function renderApp(route) {
  return render(
    <ThemeProvider theme={testTheme}>
      <MemoryRouter initialEntries={[route]}>
        <App />
      </MemoryRouter>
    </ThemeProvider>,
  );
}
describe('App', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json([])),
    );
    sessionStorage.clear();
    delete globalThis.__notoliListPageReady;
    delete globalThis.__notoliAutoReady;
    delete globalThis.__notoliReadyCalls;
  });
  test('when the route is /login, it renders Login', async () => {
    renderApp('/login');
    expect(await screen.findByText('LoginPage')).toBeInTheDocument();
  });
  test('when the route is /register, it renders Register', async () => {
    renderApp('/register');
    expect(await screen.findByText('RegisterPage')).toBeInTheDocument();
  });
  test('when the route is /forgot-password, it renders ForgotPassword', async () => {
    renderApp('/forgot-password');
    expect(await screen.findByText('ForgotPasswordPage')).toBeInTheDocument();
  });
  test('when the route is /reset-password, it renders ResetPassword', async () => {
    renderApp('/reset-password?uid=abc&token=tok');
    expect(await screen.findByText('ResetPasswordPage')).toBeInTheDocument();
  });
  test('when the route is /, it renders the board redirect', async () => {
    sessionStorage.setItem('accessToken', 'token');
    renderApp('/');
    expect(await screen.findByText('BoardHomeRedirect')).toBeInTheDocument();
  });
  test('when the route is /board/:id, it renders board lists', async () => {
    sessionStorage.setItem('accessToken', 'token');
    renderApp('/board/1');
    expect(await screen.findByText('BoardListsPage')).toBeInTheDocument();
  });
  test('when the route is /board/:id/list/:id, it renders list tasks', async () => {
    sessionStorage.setItem('accessToken', 'token');
    renderApp('/board/1/list/2');
    expect(await screen.findByText('ListTasksPage')).toBeInTheDocument();
  });
  test('when a child triggers showSnackbar, it renders the snackbar message', async () => {
    renderApp('/login');
    await userEvent.click(
      await screen.findByRole('button', {
        name: /loginpage/i,
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('login ok');
  });
  test.each(['/boards/1', '/boards/1/list/2', '/connections/missing'])(
    'shows a missing page without redirecting %s',
    (path) => {
      renderApp(path);
      expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
      expect(screen.queryByText('BoardHomeRedirect')).not.toBeInTheDocument();
    },
  );
  test('when a protected route is visited without a token, it redirects to login', () => {
    renderApp('/board/1');
    expect(document.body.textContent).toContain('LoginRedirect');
  });
  test('when the app bar toggles the drawer, it calls setDrawerOpen', async () => {
    sessionStorage.setItem('accessToken', 'token');
    renderApp('/');
    await userEvent.click(
      screen.getByRole('button', {
        name: /toggledrawer/i,
      }),
    );
    expect(screen.getByTestId('drawer')).toHaveTextContent('DrawerOpen');
  });
  test('Back abandons a pending list while the previous board is still visible', async () => {
    sessionStorage.setItem('accessToken', 'token');
    renderApp('/board/1');
    await userEvent.click(await screen.findByRole('button', { name: 'OpenList' }));
    expect(await screen.findByTestId('hidden-list-page')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByTestId('hidden-list-page')).not.toBeInTheDocument();
    expect(screen.getByTestId('active-board-page')).toBeVisible();
  });
  test('when a board route is loading, it keeps the previous page visible until ready', async () => {
    sessionStorage.setItem('accessToken', 'token');
    renderApp('/board/1');
    await userEvent.click(
      screen.getByRole('button', {
        name: /openlist/i,
      }),
    );
    expect(screen.getByTestId('active-board-page')).toBeInTheDocument();
    expect(screen.getByTestId('hidden-list-page')).toBeInTheDocument();
    act(() => {
      globalThis.__notoliListPageReady();
    });
    expect(await screen.findByTestId('active-list-page')).toBeInTheDocument();
    expect(screen.queryByTestId('active-board-page')).not.toBeInTheDocument();
  });
  test.each([
    [240, 430, false],
    [430, 240, false],
    [240, 240, false],
    [240, 430, true],
  ])(
    'paper changes from %i to %i after readiness (reduced motion %s)',
    async (from, to, reduce) => {
      sessionStorage.setItem('accessToken', 'token');
      renderApp('/board/1');
      await userEvent.click(await screen.findByRole('button', { name: 'OpenList' }));
      const board = screen.getByTestId('active-board-page');
      const list = screen.getByTestId('hidden-list-page');
      board.getBoundingClientRect = () => ({ height: from });
      list.getBoundingClientRect = () => ({ height: to });
      list.animate = vi.fn();
      vi.stubGlobal('matchMedia', () => ({ matches: reduce }));
      act(() => globalThis.__notoliListPageReady());
      expect(list).toBeVisible();
      if (reduce || from === to) {
        expect(list.animate).not.toHaveBeenCalled();
      } else {
        expect(list.animate).toHaveBeenCalledExactlyOnceWith(
          [
            expect.objectContaining({ height: `${from}px` }),
            expect.objectContaining({ height: `${to}px` }),
          ],
          expect.anything(),
        );
      }
    },
  );
  test('a loaded page can report readiness without creating a render feedback loop', async () => {
    sessionStorage.setItem('accessToken', 'token');
    globalThis.__notoliAutoReady = true;
    const boards = Promise.withResolvers();
    fetch.mockReturnValueOnce(boards.promise);
    renderApp('/board/1/list/2');
    expect(await screen.findByTestId('active-list-page')).toBeInTheDocument();
    expect(globalThis.__notoliReadyCalls).toBe(1);
    await act(async () => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        globalThis.__notoliListPageReady();
      }
    });
    expect(globalThis.__notoliReadyCalls).toBe(1);
    await act(async () => boards.resolve(Response.json([])));
  });
  test('automatic readiness settles a navigation transition and controls stay responsive', async () => {
    sessionStorage.setItem('accessToken', 'token');
    globalThis.__notoliAutoReady = true;
    renderApp('/board/1');
    await userEvent.click(screen.getByRole('button', { name: /openlist/i }));
    expect(screen.getByTestId('active-list-page')).toBeInTheDocument();
    expect(screen.queryByTestId('active-board-page')).not.toBeInTheDocument();
    expect(globalThis.__notoliReadyCalls).toBeLessThanOrEqual(2);
    await userEvent.click(screen.getByRole('button', { name: /toggledrawer/i }));
    expect(screen.getByTestId('drawer')).toHaveTextContent('DrawerOpen');
  });
});

test('a failed pending board chunk becomes a visible recoverable route', async () => {
  vi.resetModules();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json([])),
  );
  sessionStorage.setItem('accessToken', 'token');
  let rejectChunk;
  const pending = new Promise((_resolve, reject) => {
    rejectChunk = reject;
  });
  vi.doMock('./pages/boards/ListTasksPage', () => pending);
  const { default: FailedApp } = await import('./App');
  const { browserLocation } = await import('./services/navigation/navigationService');
  const reload = vi.spyOn(browserLocation, 'reload').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  render(
    <MemoryRouter initialEntries={['/board/1']}>
      <Link to="/login">Sign in</Link>
      <FailedApp />
    </MemoryRouter>,
  );
  await userEvent.click(await screen.findByRole('button', { name: 'OpenList' }));
  expect(screen.getByTestId('active-board-page')).toBeVisible();
  await act(async () => {
    rejectChunk(new Error('missing chunk'));
  });
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(screen.queryByTestId('active-board-page')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Reload page' }));
  expect(reload).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByRole('link', { name: 'Sign in' }));
  expect(await screen.findByText('LoginPage')).toBeVisible();
  vi.restoreAllMocks();
  vi.doUnmock('./pages/boards/ListTasksPage');
});

describe('real session route lifecycle', () => {
  let SessionApp;
  beforeEach(async () => {
    vi.resetModules();
    vi.doUnmock('react-router');
    vi.doUnmock('./components/app-core/AuthenticatedRoute');
    vi.doUnmock('./components/app-core/AppHeader');
    vi.doUnmock('./components/app/BoardNavigationDrawer');
    vi.doUnmock('./components/app/BoardHomeRedirect');
    vi.doUnmock('./pages/authentication/Login');
    vi.doUnmock('./pages/authentication/Register');
    vi.doUnmock('./pages/authentication/ForgotPassword');
    vi.doUnmock('./pages/authentication/ResetPassword');
    vi.doUnmock('./pages/boards/BoardListsPage');
    vi.doUnmock('./pages/boards/ListTasksPage');
    SessionApp = (await import('./App')).default;
  });

  const reply = (body, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const credentials = {
    access: 'access',
    refresh: 'refresh',
    username: 'Reader',
    email: 'reader@example.com',
  };
  let mcpEnabled;
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    mcpEnabled = true;
    window.history.replaceState({}, '', '/login');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (url.endsWith('/.well-known/oauth-protected-resource/mcp')) {
          return mcpEnabled ? reply({ resource: 'http://localhost:8000/mcp' }) : reply({}, 404);
        }
        if (url.includes('/auth/login/') || url.includes('/auth/register/')) {
          return reply(credentials);
        }
        if (url.includes('/auth/mcp/authorize/')) {
          return reply({
            ticket: 'ticket',
            application: { name: 'Reader app', client_id: 'client' },
            user: { username: 'Reader' },
            permissions: [],
          });
        }
        if (url.endsWith('/auth/mcp/connections/')) return reply({ applications: [] });
        if (url.endsWith('/api/boards/1/')) return reply({ id: 1, name: 'Campout' });
        if (url.endsWith('/api/lists/2/')) return reply({ id: 2, name: 'At the lake' });
        if (url.includes('/api/expired/')) return reply({}, 401);
        return reply([]);
      }),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test.each(['menu', 'user profile', 'notifications'])(
    'browser Back reveals the prior board with %s open',
    async (name) => {
      const { startSession } = await import('./services/authentication/sessionState');
      startSession(credentials);
      window.history.replaceState({}, '', '/board/1');
      window.history.pushState({ idx: 1, key: 'list' }, '', '/board/1/list/2');
      render(<SessionApp />);
      await waitFor(() => expect(document.title).toBe('Notoli - Campout - At the lake'));
      await userEvent.click(screen.getByRole('button', { name }));
      expect(screen.queryByRole('button', { name: 'menu' })).not.toBeInTheDocument();
      window.history.back();
      await waitFor(() => expect(window.location.pathname).toBe('/board/1'));
      expect(await screen.findByRole('button', { name: 'menu' })).toBeVisible();
      await waitFor(() => expect(screen.getByText('Campout')).toBeVisible());
    },
  );

  test('opening Connected Apps from a list clears the board header and list title', async () => {
    const { startSession } = await import('./services/authentication/sessionState');
    startSession(credentials);
    window.history.replaceState({}, '', '/board/1/list/2');
    render(<SessionApp />);
    await waitFor(() => expect(document.title).toBe('Notoli - Campout - At the lake'));

    await userEvent.click(screen.getByRole('button', { name: 'user profile' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Connected Apps' }));

    expect(await screen.findByRole('heading', { name: 'Connected Apps' })).toBeVisible();
    expect(screen.getByRole('banner')).toHaveTextContent('notoli');
    expect(document.title).toBe('Notoli - Connected Apps');
  });

  test('a disabled note redirects to a checklist with the latest preference', async () => {
    const { startSession } = await import('./services/authentication/sessionState');
    startSession(credentials);
    window.history.replaceState({}, '', '/board/1/list/2');
    let enabled = true;
    const defaultFetch = fetch.getMockImplementation();
    fetch.mockImplementation(async (url, options) => {
      if (url.endsWith('/api/settings/')) return reply({ descriptive_task_modal: enabled });
      if (url.includes('/api/tasks/?list=2')) return reply([{ id: 3, text: 'Book a campsite' }]);
      return defaultFetch(url, options);
    });
    render(<SessionApp />);
    const title = await screen.findByRole('link', { name: 'View Book a campsite' });

    enabled = false;
    await userEvent.click(title);
    // The lazy note route must load before it can redirect to the checklist.
    await vi.dynamicImportSettled();
    await waitFor(() => {
      expect(window.location.pathname).toBe('/board/1/list/2');
      expect(screen.getByText('Book a campsite')).toBeVisible();
      expect(screen.queryByRole('link', { name: 'View Book a campsite' })).not.toBeInTheDocument();
    });
    await userEvent.click(screen.getByRole('button', { name: 'Add task' }));
    expect(screen.queryByRole('button', { name: 'Details' })).not.toBeInTheDocument();
  });

  async function submitPendingAuthRequest(page) {
    const pending = Promise.withResolvers();
    const defaultFetch = fetch.getMockImplementation();
    fetch.mockImplementation((url, options) =>
      url.endsWith('/auth/' + page + '/') ? pending.promise : defaultFetch(url, options),
    );
    const query = page === 'reset-password' ? '?uid=user&token=reset' : '';
    window.history.replaceState({}, '', '/' + page + query);
    render(<SessionApp />);
    const form = await screen.findByRole('form');
    for (const label of ['Email', 'Password', 'Confirm password', 'New password']) {
      const input = screen.queryByLabelText(label, { exact: true });
      if (input)
        fireEvent.change(input, {
          target: { value: label === 'Email' ? credentials.email : 'password123' },
        });
    }
    fireEvent.submit(form);
    expect(fetch.mock.calls.some(([url]) => url.endsWith('/auth/' + page + '/'))).toBe(true);
    return pending;
  }

  describe.each(['login', 'register', 'forgot-password', 'reset-password'])(
    '%s request lifecycle',
    (page) => {
      test.each(['success', 'failure'])(
        'ignores a late %s after leaving the form',
        async (outcome) => {
          const pending = await submitPendingAuthRequest(page);
          const destination = page === 'login' ? '/register' : '/login';
          await userEvent.click(
            screen.getByRole('link', {
              name: page === 'login' ? /create account/i : /sign in|login|log in/i,
            }),
          );
          expect(window.location.pathname).toBe(destination);
          await act(async () => {
            if (outcome === 'success') pending.resolve(reply(credentials));
            else pending.reject(new Error('Abandoned request'));
          });
          expect(window.location.pathname).toBe(destination);
          expect(sessionStorage.getItem('accessToken')).toBeNull();
          expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        },
      );
    },
  );

  test('a late login response cannot replace the new account', async () => {
    const pending = await submitPendingAuthRequest('login');
    const { startSession } = await import('./services/authentication/sessionState');
    act(() => startSession({ access: 'new-access', refresh: 'new-refresh' }));
    await act(async () => pending.resolve(reply(credentials)));
    expect(sessionStorage.getItem('accessToken')).toBe('new-access');
    expect(window.location.pathname).toBe('/login');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test.each(['login', 'register'])(
    '%s reports a current request’s storage failure',
    async (page) => {
      const pending = await submitPendingAuthRequest(page);
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('Storage unavailable');
      });
      await act(async () => pending.resolve(reply(credentials)));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        page === 'login' ? 'Sign-in failed.' : 'Unable to access browser session storage.',
      );
      expect(sessionStorage.getItem('accessToken')).toBeNull();
      expect(window.location.pathname).toBe('/' + page);
    },
  );

  test.each(['login', 'register'])(
    'keeps the real %s success message across the session transition',
    async (page) => {
      window.history.replaceState({}, '', `/${page}`);
      render(<SessionApp />);
      const user = userEvent.setup();
      await user.type(await screen.findByRole('textbox', { name: 'Email' }), 'reader@example.com');
      await user.type(screen.getByLabelText('Password', { exact: true }), 'password123');
      if (page === 'register') {
        await user.type(screen.getByRole('textbox', { name: /Username/ }), 'Reader');
        await user.type(screen.getByLabelText('Confirm password'), 'password123');
      }
      await user.click(
        screen.getByRole('button', {
          name: page === 'login' ? /^Sign in$/i : /^Create account$/i,
        }),
      );
      expect(
        await screen.findByText(
          page === 'login' ? 'Welcome Reader!' : /Account created! Welcome to/,
        ),
      ).toBeVisible();
      expect(await screen.findByLabelText('user profile')).toBeVisible();
      expect(sessionStorage.getItem('accessToken')).toBe('access');
    },
  );

  test('ordinary login opens the last accessible board through the home route', async () => {
    localStorage.setItem('notoli:lastBoardByUser', JSON.stringify({ Reader: '12' }));
    const defaultFetch = fetch.getMockImplementation();
    fetch.mockImplementation((url, ...options) => {
      if (url.endsWith('/api/boards/')) {
        return Promise.resolve(
          reply([
            { id: 3, name: 'First' },
            { id: 12, name: 'Remembered' },
          ]),
        );
      }
      if (url.endsWith('/api/boards/12/')) {
        return Promise.resolve(reply({ id: 12, name: 'Remembered' }));
      }
      return defaultFetch(url, ...options);
    });

    render(<SessionApp />);
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: 'Email' }), 'reader@example.com');
    await user.type(screen.getByLabelText('Password', { exact: true }), 'password123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Remembered' })).toBeVisible();
    expect(window.location.pathname).toBe('/board/12');
    expect(fetch.mock.calls.filter(([url]) => url.endsWith('/api/boards/'))).toHaveLength(1);
  });

  test('an empty home opens board visibility and creation controls in the drawer', async () => {
    const { startSession } = await import('./services/authentication/sessionState');
    startSession(credentials);
    window.history.replaceState({}, '', '/');
    const defaultFetch = fetch.getMockImplementation();
    fetch.mockImplementation((url, ...options) => {
      if (url.endsWith('/api/boards/')) return Promise.resolve(reply([]));
      if (url.endsWith('/api/settings/visibility/')) {
        return Promise.resolve(
          reply({ boards: [{ id: 3, name: 'Hidden board', visible: false }], lists: [] }),
        );
      }
      return defaultFetch(url, ...options);
    });
    render(<SessionApp />);
    const drawer = await screen.findByRole('navigation', { name: 'Board navigation' });
    expect(drawer).toHaveTextContent('No boards in your view.');
    expect(screen.queryByRole('main', { hidden: true })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add board' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Board/List Visibility' }));
    expect(await screen.findByRole('dialog', { name: 'Board/List Visibility' })).toBeVisible();
    expect(await screen.findByText('Hidden board')).toBeVisible();
  });

  test.each(['drawer retry', 'returning home'])(
    'recovers a failed board lookup through %s',
    async (recovery) => {
      const { startSession } = await import('./services/authentication/sessionState');
      startSession(credentials);
      window.history.replaceState({}, '', '/');
      const defaultFetch = fetch.getMockImplementation();
      const list = vi
        .fn()
        .mockResolvedValueOnce(reply({}, 503))
        .mockResolvedValueOnce(reply([{ id: 12, name: 'Recovered' }]));
      fetch.mockImplementation((url, ...options) => {
        if (url.endsWith('/api/boards/')) return list();
        if (url.endsWith('/api/boards/12/'))
          return Promise.resolve(reply({ id: 12, name: 'Recovered' }));
        return defaultFetch(url, ...options);
      });
      render(<SessionApp />);
      const drawer = await screen.findByRole('navigation', { name: 'Board navigation' });
      expect(drawer).toHaveTextContent('Couldn’t load boards.');
      expect(screen.queryByRole('main', { hidden: true })).not.toBeInTheDocument();
      expect(list).toHaveBeenCalledTimes(1);
      if (recovery === 'drawer retry') {
        await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
      } else {
        act(() => {
          window.history.pushState({}, '', '/login');
          window.dispatchEvent(new PopStateEvent('popstate'));
        });
        expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible();
        act(() => {
          window.history.pushState({}, '', '/');
          window.dispatchEvent(new PopStateEvent('popstate'));
        });
      }
      expect(await screen.findByRole('heading', { name: 'Recovered' })).toBeVisible();
      expect(list).toHaveBeenCalledTimes(2);
    },
  );

  test('shows the queued logout message after the session shell and lazy Login change', async () => {
    const { startSession } = await import('./services/authentication/sessionState');
    startSession(credentials);
    window.history.replaceState({}, '', '/');
    render(<SessionApp />);
    const user = userEvent.setup();
    await user.click(await screen.findByLabelText('user profile'));
    await user.click(screen.getByText('Sign out'));
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible();
    expect(await screen.findByText('Signed out.')).toBeVisible();
    expect(sessionStorage.getItem('pendingSnackbar')).toBeNull();
  });

  test('shows expiry feedback after a reactive guard redirects to lazy Login', async () => {
    sessionStorage.setItem('accessToken', 'expired');
    window.history.replaceState({}, '', '/');
    render(<SessionApp />);
    expect(await screen.findByLabelText('user profile')).toBeVisible();
    const { apiFetch } = await import('./services/http/requestClient');
    await act(() => apiFetch('/api/expired/'));
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible();
    expect(await screen.findByText('Your session expired. Please sign in again.')).toBeVisible();
  });

  test('keeps a consent link in place while discovery is pending or unavailable', async () => {
    const pending = Promise.withResolvers();
    const defaultFetch = fetch.getMockImplementation();
    fetch.mockImplementation((url, options) =>
      url.endsWith('/.well-known/oauth-protected-resource/mcp')
        ? pending.promise
        : defaultFetch(url, options),
    );
    const path = '/connections/authorize?state=keep%26this';
    window.history.replaceState({}, '', path);
    render(<SessionApp />);
    expect(await screen.findByText('Loading connections…')).toBeVisible();
    expect(window.location.pathname + window.location.search).toBe(path);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/.well-known/oauth-protected-resource/mcp'),
      expect.objectContaining({ credentials: 'omit', headers: { Accept: 'application/json' } }),
    );
    await act(() => pending.resolve(reply({}, 503)));
    expect(await screen.findByRole('button', { name: 'Reload page' })).toBeVisible();
    expect(window.location.pathname + window.location.search).toBe(path);
    expect(fetch.mock.calls.some(([url]) => url.includes('/auth/mcp/'))).toBe(false);
  });

  test('disabled MCP redirects old connection links without fetching consent', async () => {
    mcpEnabled = false;
    window.history.replaceState({}, '', '/connections/authorize?client_id=reader');
    render(<SessionApp />);
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible();
    expect(screen.queryByText('Connect to Notoli')).not.toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => url.includes('/auth/mcp/'))).toBe(false);
    expect(window.location.pathname).toBe('/login');
    expect(new URLSearchParams(window.location.search).get('next') || '').not.toContain(
      '/connections',
    );
  });

  test('retains the complete consent query through lazy login and account publication', async () => {
    const pending = '/connections/authorize?state=keep%26this&client_id=reader';
    window.history.replaceState({}, '', pending);
    render(<SessionApp />);
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: 'Email' }), 'reader@example.com');
    expect(new URLSearchParams(window.location.search).get('next')).toBe(pending);
    await user.type(screen.getByLabelText('Password', { exact: true }), 'password123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Connect to Notoli')).toBeVisible();
    expect(`${window.location.pathname}${window.location.search}`).toBe(pending);
    expect(await screen.findByText('Signed in as Reader')).toBeVisible();
  });

  test('account replacement closes account menus and presents only the current profile', async () => {
    const { startSession } = await import('./services/authentication/sessionState');
    startSession(credentials);
    window.history.replaceState({}, '', '/');
    render(<SessionApp />);
    const user = userEvent.setup();
    await user.click(await screen.findByLabelText('user profile'));
    expect(screen.getByText('reader@example.com')).toBeVisible();
    act(() =>
      startSession({
        access: 'next',
        refresh: 'next-r',
        username: 'Next',
        email: 'next@example.com',
      }),
    );
    expect(screen.queryByText('reader@example.com')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('user profile'));
    expect(screen.getByText('next@example.com')).toBeVisible();
  });
});
