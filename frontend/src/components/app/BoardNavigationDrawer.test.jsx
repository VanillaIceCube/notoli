import useBoardList from '../../hooks/boards/useBoardList';
import useSession from '../../hooks/authentication/useSession';
import {
  getSessionVersion,
  rotateSessionTokens,
  startSession,
} from '../../services/authentication/sessionState';
vi.mock('@mui/material', async () => await vi.importActual('@mui/material'));
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BoardNavigationDrawer from './BoardNavigationDrawer';
import { boardFixtures } from '../../test-helpers/fixtures';
import { createDeferred, renderWithProviders } from '../../test-helpers/utils';
import {
  addBoardCollaborator,
  createBoard,
  deleteBoard,
  fetchBoard as fetchBoardApi,
  fetchBoards as fetchBoardsApi,
  removeBoardCollaborator,
  updateBoard,
} from '../../services/boards/notoliApiClient';
const { mockNavigate } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
}));
vi.mock('react-router', async () => ({
  ...(await vi.importActual('react-router')),
  useNavigate: () => mockNavigate,
}));
vi.mock('../../services/boards/notoliApiClient', () => ({
  addBoardCollaborator: vi.fn(),
  createBoard: vi.fn(),
  deleteBoard: vi.fn(),
  fetchBoard: vi.fn(),
  fetchBoards: vi.fn(),
  removeBoardCollaborator: vi.fn(),
  updateBoard: vi.fn(),
}));
const defaultBoards = boardFixtures;
function DrawerWithBoards(props) {
  const boardList = useBoardList();
  return <BoardNavigationDrawer {...props} boardList={boardList} />;
}
function SessionDrawer(props) {
  const { version } = useSession();
  return <DrawerWithBoards key={version} {...props} />;
}
async function renderDrawer({ open = true, route = '/' } = {}) {
  const setDrawerOpen = vi.fn();
  const view = renderWithProviders(<SessionDrawer open={open} setDrawerOpen={setDrawerOpen} />, {
    routeEntries: [route],
  });
  await waitFor(() => {
    expect(fetchBoardsApi).toHaveBeenCalledWith();
  });
  return { ...view, setDrawerOpen };
}
async function openBoardList() {
  await userEvent.click(
    screen.getByRole('button', {
      name: /^Board(?: |$)/,
    }),
  );
}
describe('BoardNavigationDrawer', () => {
  test('a board removed during refresh leaves the other boards usable', async () => {
    await renderDrawer();
    await openBoardList();
    updateBoard.mockRejectedValueOnce({ status: 409 });
    fetchBoardsApi.mockResolvedValueOnce([boardFixtures[1]]);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Board actions for test_board_01' }),
    );
    await userEvent.click(screen.getByRole('menuitem', { name: /rename/i }));
    await userEvent.type(screen.getByRole('textbox'), ' draft{enter}');
    await waitFor(() => expect(screen.queryByRole('textbox')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Board actions for test_board_02' })).toBeEnabled();
  });
  test('a stale rename keeps the draft read-only until closed and reloads the latest name', async () => {
    await renderDrawer();
    await openBoardList();
    updateBoard.mockRejectedValueOnce({ status: 409 });
    fetchBoardsApi.mockResolvedValueOnce([
      { ...boardFixtures[0], name: 'Latest', updated_at: 'next' },
    ]);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Board actions for test_board_01' }),
    );
    await userEvent.click(screen.getByRole('menuitem', { name: /rename/i }));
    const input = screen.getByRole('textbox', { name: 'Board name' });
    await userEvent.type(input, ' draft{enter}');
    expect(await screen.findByText(/This board changed while you were editing/)).toBeVisible();
    expect(input).toHaveValue('test_board_01 draft');
    expect(input).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Board actions for Latest' }));
    await userEvent.click(screen.getByRole('menuitem', { name: /rename/i }));
    expect(screen.getByRole('textbox')).toHaveValue('Latest');
    expect(updateBoard).toHaveBeenCalledTimes(1);
  });
  test('a changed board requires a separate Remove using the refreshed revision', async () => {
    await renderDrawer();
    await openBoardList();
    deleteBoard.mockRejectedValueOnce({ status: 409 }).mockResolvedValueOnce();
    fetchBoardsApi.mockResolvedValueOnce([
      { ...boardFixtures[0], name: 'Latest', revision: 'next' },
    ]);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Board actions for test_board_01' }),
    );
    await userEvent.click(screen.getByRole('menuitem', { name: /remove/i }));
    expect(await screen.findByText('This board changed. Review it before deleting.')).toBeVisible();
    expect(deleteBoard).toHaveBeenCalledTimes(1);
    await userEvent.click(await screen.findByRole('button', { name: 'Board actions for Latest' }));
    await userEvent.click(screen.getByRole('menuitem', { name: /remove/i }));
    expect(deleteBoard).toHaveBeenLastCalledWith(1, 'next');
  });
  test.each([403, 404])(
    'an unavailable board is removed without exposing server details (%i)',
    async (status) => {
      await renderDrawer();
      await openBoardList();
      deleteBoard.mockRejectedValueOnce({ status, message: 'Private' });
      fetchBoardsApi.mockResolvedValueOnce([boardFixtures[1]]);
      await userEvent.click(
        await screen.findByRole('button', { name: 'Board actions for test_board_01' }),
      );
      await userEvent.click(screen.getByRole('menuitem', { name: /remove/i }));
      expect(await screen.findByText('This board is no longer available.')).toBeVisible();
      expect(screen.queryByText('Private')).not.toBeInTheDocument();
      expect(screen.queryByText('test_board_01')).not.toBeInTheDocument();
    },
  );
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.setItem('accessToken', 'token');
    sessionStorage.setItem('refreshToken', 'refresh');
    sessionStorage.setItem('username', 'owner');
    sessionStorage.setItem('email', 'owner@example.com');
    fetchBoardsApi.mockResolvedValue(defaultBoards);
  });
  test('omits account settings when signed out on /login/', () => {
    sessionStorage.clear();
    renderWithProviders(<SessionDrawer open setDrawerOpen={vi.fn()} />, {
      routeEntries: ['/login/'],
    });
    expect(screen.getByText('notoli')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Settings' })).not.toBeInTheDocument();
  });

  test('when the drawer is closed, it keeps components hidden', async () => {
    await renderDrawer({
      open: false,
    });
    expect(screen.getByText('notoli')).not.toBeVisible();
  });
  test('when the drawer is open and the board list is expanded, it renders fetched boards', async () => {
    await renderDrawer();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeVisible();
    await openBoardList();
    expect(await screen.findByText('test_board_01')).toBeInTheDocument();
    expect(screen.getByText('test_board_02')).toBeInTheDocument();
  });
  test('when fetching boards fails, it shows an error message', async () => {
    fetchBoardsApi.mockRejectedValueOnce(new Error('HTTP 500'));
    await renderDrawer();
    await openBoardList();
    expect(await screen.findByText('Couldn’t load boards.')).toBeInTheDocument();
  });
  test('when refreshing boards fails, it keeps the existing board list visible', async () => {
    await renderDrawer();
    await openBoardList();
    expect(await screen.findByText('test_board_01')).toBeInTheDocument();
    const deferred = Promise.withResolvers();
    fetchBoardsApi.mockReturnValueOnce(deferred.promise);
    act(() => {
      rotateSessionTokens({ access: 'token-2' }, getSessionVersion(), 'refresh');
    });
    await waitFor(() => {
      expect(fetchBoardsApi).toHaveBeenCalledWith();
    });
    expect(screen.getByText('test_board_01')).toBeInTheDocument();
    expect(screen.getByText('test_board_02')).toBeInTheDocument();
    deferred.reject(new Error('HTTP 500'));
    expect(await screen.findByText('Couldn’t load boards.')).toBeInTheDocument();
    expect(screen.getByText('test_board_01')).toBeInTheDocument();
    expect(screen.getByText('test_board_02')).toBeInTheDocument();
  });
  test('when the Board header is clicked, it expands the list', async () => {
    await renderDrawer();
    await openBoardList();
    expect(await screen.findByText('test_board_01')).toBeInTheDocument();
  });
  test('when the Board header is clicked again, it collapses the list', async () => {
    await renderDrawer();
    const toggleButton = screen.getByRole('button', {
      name: /^Board(?: |$)/,
    });
    await userEvent.click(toggleButton);
    expect(await screen.findByText('test_board_01')).toBeInTheDocument();
    await userEvent.click(toggleButton);
    await waitFor(() => {
      expect(screen.queryByText('test_board_01')).not.toBeInTheDocument();
    });
  });
  test('the header close button dismisses navigation from the keyboard', async () => {
    const { setDrawerOpen } = await renderDrawer();
    screen.getByRole('button', { name: 'Close navigation' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(setDrawerOpen).toHaveBeenCalledWith(false);
  });
  test('when a board item is clicked, it navigates to the board route', async () => {
    await renderDrawer();
    await openBoardList();
    const board = await screen.findByRole('link', { name: 'test_board_01' });
    expect(board).toHaveAttribute('href', '/board/1');
    expect(board).not.toHaveAttribute('aria-current');
    await userEvent.click(board);
    expect(board).toHaveAttribute('aria-current', 'page');
  });
  test.runIf(import.meta.env.MODE === 'phone')(
    'phone board section keeps its bottom divider visible when collapsed and while scrolling',
    async () => {
      fetchBoardsApi.mockResolvedValueOnce(
        Array.from({ length: 24 }, (_, index) => ({
          ...boardFixtures[0],
          id: index + 1,
          name: `Board ${index + 1}`,
        })),
      );
      await renderDrawer({ route: '/board/1' });
      const nav = screen.getByRole('navigation', { name: 'Board navigation' });
      const toggle = await within(nav).findByRole('button', { name: 'Board Board 1' });
      const [, bottomRule] = within(nav).getAllByRole('separator');
      expect(bottomRule).toBeVisible();
      expect(bottomRule.getBoundingClientRect().top).toBeCloseTo(
        toggle.getBoundingClientRect().bottom,
        0,
      );

      await userEvent.click(toggle);
      const add = await within(nav).findByRole('button', { name: 'Add board' });
      await act(() =>
        Promise.all(nav.getAnimations({ subtree: true }).map((animation) => animation.finished)),
      );
      expect(add.getBoundingClientRect().top).toBeGreaterThan(nav.getBoundingClientRect().bottom);
      const ruleTop = bottomRule.getBoundingClientRect().top;
      expect(ruleTop).toBeLessThan(
        screen.getByRole('button', { name: 'Settings' }).getBoundingClientRect().top,
      );
      add.scrollIntoView({ block: 'nearest' });
      await waitFor(() =>
        expect(add.getBoundingClientRect().bottom).toBeLessThanOrEqual(ruleTop + 1),
      );
      expect(bottomRule.getBoundingClientRect().top).toBe(ruleTop);
    },
  );
  test.runIf(import.meta.env.MODE === 'phone')(
    'phone board reordering saves the drop and leaves the active board selected',
    async () => {
      const user = userEvent.setup();
      const view = await renderDrawer({ route: '/board/1' });
      await openBoardList();
      await user.click(
        await screen.findByRole('button', { name: 'Board actions for test_board_02' }),
      );
      fireEvent.click(screen.getByRole('menuitem', { name: 'Reorder' }));
      expect(screen.queryByText('Loading page…')).not.toBeInTheDocument();
      const handle = await screen.findByRole('button', { name: 'Drag test_board_02' });
      await waitFor(() => expect(handle).toHaveFocus());
      await user.keyboard('[Space]');
      await waitFor(() => expect(handle).toHaveAttribute('aria-pressed', 'true'));
      const first = screen.getByRole('button', { name: 'Drag test_board_01' });
      await user.keyboard('[ArrowUp]');
      await waitFor(() => {
        expect(handle.getBoundingClientRect().top).toBeLessThan(first.getBoundingClientRect().top);
      });
      await user.keyboard('[Space]');
      await user.click(screen.getByRole('button', { name: 'Done reordering' }));
      expect(screen.getAllByRole('link')[0]).toHaveAttribute('href', '/board/2');
      expect(screen.getByRole('link', { current: 'page' })).toHaveAttribute('href', '/board/1');
      view.unmount();
      await renderDrawer({ route: '/board/1' });
      await openBoardList();
      expect((await screen.findAllByRole('link'))[0]).toHaveAttribute('href', '/board/2');
      localStorage.removeItem('notoli:boardOrder:owner');
    },
  );
  test.runIf(import.meta.env.MODE === 'phone')(
    'phone board indicator starts on the selected row and follows the next selection',
    async () => {
      await renderDrawer({ route: '/board/2' });
      fireEvent.click(await screen.findByRole('button', { name: 'Board test_board_02' }));

      const list = screen.getByRole('list', { name: 'Boards' });
      function expectMarkerOn(name) {
        const current = screen.getByRole('link', { name, current: 'page' }).getBoundingClientRect();
        const marker = getComputedStyle(list, '::before');
        const center = new DOMMatrix(marker.transform).m42 + parseFloat(marker.height) / 2;
        expect(center).toBeCloseTo(
          current.top - list.getBoundingClientRect().top + current.height / 2,
          0,
        );
      }

      expectMarkerOn('test_board_02');
      fireEvent.click(screen.getByRole('link', { name: 'test_board_01' }));
      await waitFor(() => expectMarkerOn('test_board_01'));
    },
  );
  test.runIf(import.meta.env.MODE === 'phone')(
    'phone board selection keeps rows in place and preserves wrapping through reorder',
    async () => {
      const name = 'Research and conference planning for the spring workshop';
      fetchBoardsApi.mockResolvedValueOnce([{ ...boardFixtures[0], name }, boardFixtures[1]]);
      await renderDrawer({ route: '/board/2' });
      await openBoardList();
      const link = await screen.findByRole('link', { name });
      const metrics = () => {
        const label = within(screen.getByLabelText('Boards')).getByText(name);
        return [getComputedStyle(label).fontWeight, label.offsetWidth, label.offsetHeight];
      };
      const original = metrics();
      const rowTop = link.getBoundingClientRect().top;
      fireEvent.click(link);
      expect(link).toHaveAttribute('aria-current', 'page');
      expect(screen.getByRole('button', { name: 'Board ' + name })).toBeVisible();
      expect(link.getBoundingClientRect().top).toBe(rowTop);
      expect(metrics()).toEqual(original);
      await userEvent.click(screen.getByRole('button', { name: 'Board actions for ' + name }));
      await userEvent.click(screen.getByRole('menuitem', { name: 'Reorder' }));
      await screen.findByRole('button', { name: 'Drag ' + name });
      expect(metrics()).toEqual(original);
    },
  );
  test('the marker follows the current board even when a name wraps', async () => {
    await renderDrawer({ route: '/board/1' });
    await openBoardList();
    const first = await screen.findByRole('link', { name: 'test_board_01' });
    const second = screen.getByRole('link', { name: 'test_board_02' });
    const list = screen.getByRole('list', { name: 'Boards' });
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue({ top: 100 });
    vi.spyOn(first, 'getBoundingClientRect').mockReturnValue({ top: 110, height: 40 });
    vi.spyOn(second, 'getBoundingClientRect').mockReturnValue({ top: 152, height: 60 });

    await userEvent.click(second);
    expect(first).not.toHaveAttribute('aria-current');
    expect(second).toHaveAttribute('aria-current', 'page');
    expect(list.style.getPropertyValue('--board-center')).toBe('82px');

    await userEvent.click(first);
    expect(list.style.getPropertyValue('--board-center')).toBe('30px');
  });
  test('when the owner opens a board menu, Share, Rename, and Remove are visible', async () => {
    await renderDrawer();
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[0]);
    expect(
      screen.getByRole('menuitem', {
        name: /share/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', {
        name: /remove/i,
      }),
    ).toBeInTheDocument();
  });
  test('starting an add while drag handles load keeps focus on the new board draft', async () => {
    const loading = createDeferred();
    vi.doMock('../boards/SortableRows', async () => {
      await loading.promise;
      return vi.importActual('../boards/SortableRows');
    });
    try {
      await renderDrawer();
      await openBoardList();
      await userEvent.click(
        screen.getByRole('button', { name: 'Board actions for test_board_01' }),
      );
      await userEvent.click(screen.getByRole('menuitem', { name: 'Reorder' }));
      await userEvent.click(screen.getByRole('button', { name: 'Add board' }));
      const draft = screen.getByPlaceholderText('New Board Name...');
      await userEvent.type(draft, 'Weekend');
      await act(async () => {
        loading.resolve();
        await vi.dynamicImportSettled();
      });
      expect(draft).toHaveFocus();
      expect(draft).toHaveValue('Weekend');
      expect(screen.getByRole('link', { name: 'test_board_01' })).toBeVisible();
      expect(screen.queryByRole('button', { name: /^Drag / })).not.toBeInTheDocument();
    } finally {
      loading.resolve();
      vi.doUnmock('../boards/SortableRows');
    }
  });
  test('a collaborator can reorder shared boards without owner actions', async () => {
    sessionStorage.setItem('username', 'collab');
    sessionStorage.setItem('email', 'collab@example.com');
    await renderDrawer();
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[0]);
    expect(
      screen.getByRole('menuitem', {
        name: /share/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', {
        name: /rename/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', {
        name: /remove/i,
      }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Reorder' }));
    expect(await screen.findByRole('button', { name: 'Drag test_board_01' })).toBeVisible();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    const done = screen.getByRole('button', { name: 'Done reordering' });
    expect(within(done).getByTestId('CheckRoundedIcon')).toBeVisible();
    await userEvent.click(done);
    expect(screen.getByRole('button', { name: 'Board actions for test_board_01' })).toHaveFocus();
  });
  test('a single visible board cannot enter reorder mode', async () => {
    fetchBoardsApi.mockResolvedValueOnce([boardFixtures[0]]);
    await renderDrawer();
    await openBoardList();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Board actions for test_board_01' }),
    );
    expect(screen.getByRole('menuitem', { name: 'Reorder' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
  test('when Add board is clicked, it shows the new board input', async () => {
    await renderDrawer();
    await openBoardList();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add board/i,
      }),
    );
    expect(screen.getByPlaceholderText('New Board Name...')).toBeInTheDocument();
  });
  test('when a valid new name is submitted, it creates and renders the board', async () => {
    createBoard.mockResolvedValueOnce({
      id: 3,
      name: 'Gamma',
    });
    await renderDrawer();
    await openBoardList();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add board/i,
      }),
    );
    const input = screen.getByPlaceholderText('New Board Name...');
    await userEvent.type(input, 'Gamma{enter}');
    await waitFor(() => {
      expect(createBoard).toHaveBeenCalledWith({
        name: 'Gamma',
        description: '',
      });
    });
    expect(await screen.findByText('Gamma')).toBeInTheDocument();
  });
  test('when Rename is selected from the menu, it shows the edit input prefilled', async () => {
    await renderDrawer();
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[0]);
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    );
    const input = screen.getByRole('textbox');
    expect(input).toHaveValue('test_board_01');
  });
  test('labels a list route from the boards already loaded by the drawer', async () => {
    await renderDrawer({ route: '/board/2/list/10' });

    expect(await screen.findByRole('button', { name: 'Board test_board_02' })).toBeVisible();
    await openBoardList();
    expect(screen.getByRole('link', { name: 'test_board_02', current: 'page' })).toHaveAttribute(
      'href',
      '/board/2',
    );
    expect(screen.getByRole('link', { name: 'test_board_01' })).not.toHaveAttribute('aria-current');
    expect(fetchBoardsApi).toHaveBeenCalledTimes(1);
    expect(fetchBoardApi).not.toHaveBeenCalled();
  });

  test('when an edit is saved, it updates the active board name in the header and list', async () => {
    updateBoard.mockResolvedValueOnce({
      id: 1,
      name: 'test_board_01 Updated',
    });
    await renderDrawer({ route: '/board/1' });
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[0]);
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    );
    const input = screen.getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, 'test_board_01 Updated{enter}');
    await waitFor(() => {
      expect(updateBoard).toHaveBeenCalledWith(
        1,
        { name: 'test_board_01 Updated' },
        boardFixtures[0].updated_at,
      );
    });
    expect(await screen.findByRole('link', { name: 'test_board_01 Updated' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Board test_board_01 Updated' })).toBeVisible();
  });
  test('when Remove is selected from the menu, it removes the board', async () => {
    deleteBoard.mockResolvedValueOnce(undefined);
    await renderDrawer();
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[0]);
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /remove/i,
      }),
    );
    await waitFor(() => {
      expect(deleteBoard).toHaveBeenCalledWith(1, 'original');
    });
    await waitFor(() => {
      expect(screen.queryByText('test_board_01')).not.toBeInTheDocument();
    });
  });
  test('when Share is selected from the menu, it opens the owner sharing modal with controls', async () => {
    await renderDrawer();
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[0]);
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /share/i,
      }),
    );
    expect(
      screen.getByRole('heading', {
        name: /share.*test_board_01/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Invite a collaborator')).toBeInTheDocument();
    expect(screen.getByText('People with access')).toBeInTheDocument();
    expect(screen.getByText('owner')).toBeInTheDocument();
    expect(screen.getByText('owner@example.com')).toBeInTheDocument();
    expect(screen.getByText('Owner')).toBeInTheDocument();
    expect(screen.getByText('collab')).toBeInTheDocument();
    expect(screen.getByText('collab@example.com')).toBeInTheDocument();
    expect(screen.getByText('Collaborator')).toBeInTheDocument();
    expect(screen.queryByText(/username:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/email:/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/username or email address/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: /^add$/i,
      }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', {
        name: /remove collab/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: /remove owner/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: /close sharing dialog/i,
      }),
    ).toBeInTheDocument();
  });
  test('when the owner adds a collaborator from the drawer share modal, the modal list updates', async () => {
    addBoardCollaborator.mockResolvedValueOnce({
      ...boardFixtures[1],
      collaborators_details: [
        {
          id: 3,
          username: 'new-user',
          email: 'new@example.com',
          display_name: 'new-user',
        },
      ],
    });
    await renderDrawer();
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[1]);
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /share/i,
      }),
    );
    await userEvent.type(screen.getByLabelText(/username or email address/i), 'new@example.com');
    await userEvent.click(
      screen.getByRole('button', {
        name: /^add$/i,
      }),
    );
    await waitFor(() => {
      expect(addBoardCollaborator).toHaveBeenCalledWith(2, {
        identifier: 'new@example.com',
      });
    });
    expect(await screen.findByText('new-user')).toBeInTheDocument();
  });
  test('when adding a missing collaborator fails, it shows the error in the sharing dialog', async () => {
    addBoardCollaborator.mockRejectedValueOnce(
      new Error('No user found for that username or email.'),
    );
    await renderDrawer();
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[1]);
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /share/i,
      }),
    );
    await userEvent.type(
      screen.getByLabelText(/username or email address/i),
      'missing@example.com',
    );
    await userEvent.click(
      screen.getByRole('button', {
        name: /^add$/i,
      }),
    );
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No user found for that username or email.');
    expect(screen.getByRole('dialog')).toContainElement(alert);
    expect(screen.getByLabelText(/username or email address/i)).toHaveValue('missing@example.com');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });
  test('when the owner removes a collaborator from the drawer share modal, the modal list updates', async () => {
    removeBoardCollaborator.mockResolvedValueOnce({
      ...boardFixtures[0],
      collaborators_details: [],
    });
    await renderDrawer();
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[0]);
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /share/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('button', {
        name: /remove collab/i,
      }),
    );
    await waitFor(() => {
      expect(removeBoardCollaborator).toHaveBeenCalledWith(1, 2);
    });
    await waitFor(() => {
      expect(screen.queryByText('collab')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Owner')).toBeInTheDocument();
  });
  test('when a non-owner opens Share from the drawer, the access list is read-only', async () => {
    sessionStorage.setItem('username', 'collab');
    sessionStorage.setItem('email', 'collab@example.com');
    await renderDrawer();
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[0]);
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /share/i,
      }),
    );
    expect(screen.getByText('Sharing is read-only for collaborators.')).toBeInTheDocument();
    expect(screen.queryByText('Invite a collaborator')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/username or email address/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: /^add$/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: /remove collab/i,
      }),
    ).not.toBeInTheDocument();
  });
  test('when creating a board fails, it shows the error only in the drawer', async () => {
    createBoard.mockRejectedValueOnce(new Error('Board limit reached.'));
    await renderDrawer();
    await openBoardList();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add board/i,
      }),
    );
    const input = screen.getByPlaceholderText('New Board Name...');
    await userEvent.type(input, 'New Board{enter}');
    expect(await screen.findByText('Board limit reached.')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });
  test('when creating a board succeeds, it notifies via snackbar', async () => {
    createBoard.mockResolvedValueOnce({
      id: 99,
      name: 'Fresh Board',
    });
    await renderDrawer();
    await openBoardList();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add board/i,
      }),
    );
    const input = screen.getByPlaceholderText('New Board Name...');
    await userEvent.type(input, 'Fresh Board{enter}');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Board "Fresh Board" created!');
    await userEvent.tab();
    expect(within(alert).getByRole('button', { name: 'Close' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(screen.getByRole('navigation', { name: 'Board navigation' })).toBeVisible();
  });
  test('when renaming a board fails, it shows the error only in the drawer', async () => {
    updateBoard.mockRejectedValueOnce(new Error('Only the owner can rename this board.'));
    await renderDrawer();
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[0]);
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    );
    const input = screen.getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, 'Renamed Board{enter}');
    expect(await screen.findByText('Only the owner can rename this board.')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });
  test('when renaming a board succeeds, it notifies via snackbar', async () => {
    updateBoard.mockResolvedValueOnce({
      id: 1,
      name: 'Renamed Board',
    });
    await renderDrawer();
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[0]);
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    );
    const input = screen.getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, 'Renamed Board{enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Board renamed to "Renamed Board".');
  });
  test('when removing a board fails, it shows the error only in the drawer', async () => {
    deleteBoard.mockRejectedValueOnce(new Error('Cannot delete primary board.'));
    await renderDrawer();
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[0]);
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /remove/i,
      }),
    );
    expect(await screen.findByText('Cannot delete primary board.')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });
  test('when the active board is removed, it redirects to root route and notifies via snackbar', async () => {
    deleteBoard.mockResolvedValueOnce(undefined);

    await renderDrawer({
      route: '/board/1',
    });
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[0]);
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /remove/i,
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Board deleted.');
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });
  test('when unauthenticated, it does not call board API endpoints', async () => {
    sessionStorage.removeItem('accessToken');
    renderWithProviders(<SessionDrawer open setDrawerOpen={vi.fn()} />);
    await waitFor(() => {
      expect(fetchBoardsApi).not.toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(fetchBoardApi).not.toHaveBeenCalled();
    });
  });
  test('when token is removed before submission, onAdd does not call createBoard', async () => {
    await renderDrawer();
    await openBoardList();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add board/i,
      }),
    );
    const input = screen.getByPlaceholderText('New Board Name...');
    await userEvent.type(input, 'New Unauth Board');
    sessionStorage.removeItem('accessToken');

    // Trigger onAdd via enter or button
    await userEvent.keyboard('{enter}');
    expect(createBoard).not.toHaveBeenCalled();
    expect(await screen.findByText('Authentication required.')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });
  test('a late board list response cannot replace the new account board label', async () => {
    const pending = createDeferred();
    fetchBoardsApi
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValue([{ id: 1, name: 'New account board' }]);

    await renderDrawer({ route: '/board/1' });
    act(() => startSession({ access: 'new', refresh: 'new-r' }));
    expect(await screen.findByRole('button', { name: 'Board New account board' })).toBeVisible();

    await act(async () => {
      pending.resolve([{ id: 1, name: 'Old account board' }]);
    });
    expect(screen.getByRole('button', { name: 'Board New account board' })).toBeVisible();
    expect(screen.queryByText('Old account board')).not.toBeInTheDocument();
  });

  test('a delete finishing after account replacement cannot navigate or show a stale snackbar', async () => {
    const pending = createDeferred();
    deleteBoard.mockReturnValueOnce(pending.promise);
    await renderDrawer({ route: '/board/1' });
    await openBoardList();
    await userEvent.click((await screen.findAllByTestId('MoreVertIcon'))[0]);
    await userEvent.click(screen.getByRole('menuitem', { name: /remove/i }));
    expect(deleteBoard).toHaveBeenCalledWith(1, 'original');
    act(() => startSession({ access: 'new', refresh: 'new-r' }));
    await act(async () => {
      pending.resolve(undefined);
    });
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.queryByText('Board deleted.')).not.toBeInTheDocument();
  });
});

/* eslint-disable testing-library/no-node-access -- Real MUI portal/exit layout must be measured and its backdrop clicked. */
describe('BoardNavigationDrawer menu transitions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    fetchBoardsApi.mockResolvedValue(boardFixtures);
  });

  afterEach(() => vi.restoreAllMocks());

  async function openMenu() {
    sessionStorage.setItem('accessToken', 'fixture');
    sessionStorage.setItem('username', 'owner');
    renderWithProviders(<SessionDrawer open setDrawerOpen={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Board' }));
    const icon = (await screen.findAllByTestId('MoreVertIcon'))[0];
    const trigger = icon.closest('button') || icon;
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({
      top: 20,
      left: 20,
      right: 40,
      bottom: 40,
      width: 20,
      height: 20,
    });
    await userEvent.click(trigger);
    return trigger;
  }

  test.each(['escape', 'outside'])(
    'all owner actions survive the entire %s dismissal transition',
    async (method) => {
      const trigger = await openMenu();
      const menu = screen.getByRole('menu');
      const actions = screen.getAllByRole('menuitem');
      expect(actions.map((item) => item.textContent)).toEqual([
        'Share',
        'Rename',
        'Reorder',
        'Hide',
        'Remove',
      ]);
      // Force a measurable exit interval in jsdom (it does not lay out the paper).
      vi.spyOn(menu.parentElement, 'clientHeight', 'get').mockReturnValue(180);
      if (method === 'escape') fireEvent.keyDown(menu, { key: 'Escape' });
      else fireEvent.click(menu.closest('.MuiModal-root').querySelector('.MuiBackdrop-root'));
      for (const action of actions) expect(menu).toContainElement(action);
      await waitFor(() => expect(menu).not.toBeInTheDocument());
      expect(trigger).toHaveFocus();
    },
  );

  test('rapid reopen cancels exit cleanup and keyboard actions stay available', async () => {
    const trigger = await openMenu();
    const menu = screen.getByRole('menu');
    vi.spyOn(menu.parentElement, 'clientHeight', 'get').mockReturnValue(180);
    // Reopen while the previous exit is pending, without waiting for its timeout.
    fireEvent.keyDown(menu, { key: 'Escape' });
    fireEvent.click(trigger);
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeVisible());
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByRole('textbox')).toHaveValue('test_board_01');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });
});
/* eslint-enable testing-library/no-node-access */
