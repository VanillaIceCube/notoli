import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BoardListsPage from './BoardListsPage';
import { listFixtures, boardFixtures } from '../../test-helpers/fixtures';
import { collectRowStartPixels } from '../../test-helpers/layout';
import {
  createDeferred,
  moveFirstRowDown,
  renderWithProviders,
  waitForLoadingToFinish,
} from '../../test-helpers/utils';
import {
  createList,
  deleteList,
  fetchLists as fetchListsApi,
  fetchBoard as fetchBoardApi,
  reorderLists,
  saveVisibility,
  updateList,
} from '../../services/boards/notoliApiClient';
const { mockNavigate, mockUseParams } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockUseParams: vi.fn(),
}));
vi.mock('react-router', async () => ({
  ...(await vi.importActual('react-router')),
  useNavigate: () => mockNavigate,
  useParams: () => mockUseParams(),
}));
vi.mock('../../services/boards/notoliApiClient', () => ({
  createList: vi.fn(),
  deleteList: vi.fn(),
  fetchLists: vi.fn(),
  fetchBoard: vi.fn(),
  reorderLists: vi.fn(),
  saveVisibility: vi.fn(),
  updateList: vi.fn(),
}));
async function renderLists() {
  const setAppBarHeader = vi.fn();
  const view = renderWithProviders(<BoardListsPage setAppBarHeader={setAppBarHeader} />);
  await waitFor(() => {
    expect(fetchListsApi).toHaveBeenCalledWith('1');
  });
  await waitForLoadingToFinish();
  return {
    ...view,
    setAppBarHeader,
  };
}
function setMobilePullViewport() {
  Object.defineProperty(window, 'innerWidth', {
    value: 390,
    configurable: true,
  });
  Object.defineProperty(window, 'scrollY', {
    value: 0,
    configurable: true,
  });
  Object.defineProperty(window.navigator, 'maxTouchPoints', {
    value: 1,
    configurable: true,
  });
}
describe('BoardListsPage', () => {
  test('a stale rename keeps the draft read-only until closed and reloads the latest name', async () => {
    await renderLists();
    updateList.mockRejectedValueOnce({ status: 409 });
    fetchListsApi.mockResolvedValueOnce([
      { ...listFixtures[0], name: 'Latest', updated_at: 'next' },
    ]);
    await userEvent.click(
      await screen.findByRole('button', { name: 'List actions for test_list_01' }),
    );
    await userEvent.click(screen.getByRole('menuitem', { name: /rename/i }));
    const input = screen.getByRole('textbox', { name: 'List name' });
    await userEvent.type(input, ' draft{enter}');
    expect(await screen.findByText(/This list changed while you were editing/)).toBeVisible();
    expect(input).toHaveValue('test_list_01 draft');
    expect(input).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(await screen.findByRole('button', { name: 'List actions for Latest' }));
    await userEvent.click(screen.getByRole('menuitem', { name: /rename/i }));
    expect(screen.getByRole('textbox')).toHaveValue('Latest');
    expect(updateList).toHaveBeenCalledTimes(1);
  });
  test('a changed list requires a separate Remove using the refreshed revision', async () => {
    await renderLists();
    deleteList.mockRejectedValueOnce({ status: 409 }).mockResolvedValueOnce();
    fetchListsApi.mockResolvedValueOnce([{ ...listFixtures[0], name: 'Latest', revision: 'next' }]);
    await userEvent.click(
      await screen.findByRole('button', { name: 'List actions for test_list_01' }),
    );
    await userEvent.click(screen.getByRole('menuitem', { name: /remove/i }));
    expect(await screen.findByText('This list changed. Review it before deleting.')).toBeVisible();
    expect(deleteList).toHaveBeenCalledTimes(1);
    await userEvent.click(await screen.findByRole('button', { name: 'List actions for Latest' }));
    await userEvent.click(screen.getByRole('menuitem', { name: /remove/i }));
    expect(deleteList).toHaveBeenLastCalledWith(10, 'next');
  });
  test.each([403, 404])(
    'an unavailable list is removed without exposing server details (%i)',
    async (status) => {
      await renderLists();
      deleteList.mockRejectedValueOnce({ status, message: 'Private' });
      fetchListsApi.mockResolvedValueOnce([listFixtures[1]]);
      await userEvent.click(
        await screen.findByRole('button', { name: 'List actions for test_list_01' }),
      );
      await userEvent.click(screen.getByRole('menuitem', { name: /remove/i }));
      expect(await screen.findByText('This list is no longer available.')).toBeVisible();
      expect(screen.queryByText('Private')).not.toBeInTheDocument();
      expect(screen.queryByText('test_list_01')).not.toBeInTheDocument();
    },
  );
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.setItem('accessToken', 'token');
    mockUseParams.mockReturnValue({
      boardId: '1',
    });
    fetchListsApi.mockResolvedValue(listFixtures);
    fetchBoardApi.mockResolvedValue(boardFixtures[0]);
  });
  test('when the page loads, it shows a loading state', async () => {
    const deferred = createDeferred();
    fetchListsApi.mockReturnValueOnce(deferred.promise);
    renderWithProviders(<BoardListsPage setAppBarHeader={vi.fn()} />);
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Board lists' })).toBeEmptyDOMElement();
    deferred.resolve([]);
    expect(await screen.findByText(/no lists yet/i)).toBeInTheDocument();
  });
  test('when the board fetch succeeds, it shows the board name as the page title', async () => {
    await renderLists();
    expect(fetchBoardApi).toHaveBeenCalledWith('1');
    expect(screen.queryByText(/Board · Shared/)).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'test_board_01',
      }),
    ).toBeInTheDocument();
  });
  test('when the fetch succeeds, it renders the list items', async () => {
    await renderLists();
    expect(await screen.findByText('test_list_01')).toBeInTheDocument();
    expect(screen.getByText('test_list_02')).toBeInTheDocument();
  });
  test('when the fetch fails, it shows an error message', async () => {
    fetchListsApi.mockRejectedValueOnce(new Error('HTTP 500'));
    await renderLists();
    expect(await screen.findByText('Couldn’t load lists.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('test_list_01')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  test('when the boardId is missing, it does not fetch the lists', async () => {
    mockUseParams.mockReturnValue({
      boardId: undefined,
    });
    renderWithProviders(<BoardListsPage setAppBarHeader={vi.fn()} />);
    await waitFor(() => {
      expect(fetchListsApi).not.toHaveBeenCalled();
    });
  });
  test('when the fetch succeeds with empty data, it shows the empty state message', async () => {
    fetchListsApi.mockResolvedValueOnce([]);
    await renderLists();
    expect(await screen.findByText(/no lists yet/i)).toBeInTheDocument();
  });
  test('when the add flow is opened, it shows the input', async () => {
    await renderLists();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add list/i,
      }),
    );
    expect(screen.getByPlaceholderText(/new list name/i)).toBeInTheDocument();
  });
  test('when a valid add is submitted, it creates and renders the new item', async () => {
    createList.mockResolvedValueOnce({
      id: 12,
      name: 'test_list_03',
    });
    await renderLists();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add list/i,
      }),
    );
    const input = screen.getByPlaceholderText(/new list name/i);
    await userEvent.type(input, 'test_list_03{enter}');
    await waitFor(() => {
      expect(createList).toHaveBeenCalledWith('1', {
        name: 'test_list_03',
        board: '1',
        description: '',
      });
    });
    expect(await screen.findByText('test_list_03')).toBeInTheDocument();
  });
  test('when create fails, it shows an error message', async () => {
    createList.mockRejectedValueOnce(new Error('HTTP 500'));
    await renderLists();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add list/i,
      }),
    );
    const input = screen.getByPlaceholderText(/new list name/i);
    await userEvent.type(input, 'test_list_03{enter}');
    expect(await screen.findByText('HTTP 500')).toBeInTheDocument();
  });
  test('when add is opened and Escape is pressed, it closes the add input', async () => {
    await renderLists();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add list/i,
      }),
    );
    const input = screen.getByPlaceholderText(/new list name/i);
    await userEvent.type(input, 'test_list_03{Escape}');
    expect(screen.queryByPlaceholderText(/new list name/i)).not.toBeInTheDocument();
  });
  test('when rename is opened, it shows the edit input prefilled', async () => {
    await renderLists();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /list actions for test_list_01/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    );
    const input = screen.getByRole('textbox');
    expect(input).toHaveValue('test_list_01');
    expect(screen.getByText('01')).toBeVisible();
  });
  test('when row actions are opened, edit, reorder, and delete actions include icons', async () => {
    await renderLists();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /list actions for test_list_01/i,
      }),
    );
    expect(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    ).toContainElement(screen.getByTestId('EditIcon'));
    expect(
      screen.getByRole('menuitem', {
        name: /reorder/i,
      }),
    ).toContainElement(screen.getByTestId('ReorderIcon'));
    expect(
      screen.getByRole('menuitem', {
        name: /remove/i,
      }),
    ).toContainElement(screen.getByTestId('DeleteIcon'));
  });
  test('when a valid edit is submitted, it updates the item', async () => {
    updateList.mockResolvedValueOnce({
      id: 10,
      name: 'test_list_01 Updated',
    });
    await renderLists();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /list actions for test_list_01/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    );
    const input = screen.getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, 'test_list_01 Updated{enter}');
    await waitFor(() => {
      expect(updateList).toHaveBeenCalledWith(
        10,
        { name: 'test_list_01 Updated' },
        listFixtures[0].updated_at,
      );
    });
    expect(await screen.findByText('test_list_01 Updated')).toBeInTheDocument();
  });
  test('when update fails, it shows an error message', async () => {
    updateList.mockRejectedValueOnce(new Error('HTTP 500'));
    await renderLists();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /list actions for test_list_01/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    );
    const input = screen.getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, 'test_list_01 Updated{enter}');
    expect(await screen.findByText('HTTP 500')).toBeInTheDocument();
  });
  test('when rename is opened and Escape is pressed, it closes the edit input', async () => {
    await renderLists();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /list actions for test_list_01/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    );
    const input = screen.getByRole('textbox');
    await userEvent.type(input, '{Escape}');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
  test('hiding a list explains how to restore it', async () => {
    await renderLists();
    await userEvent.click(screen.getByRole('button', { name: /list actions for test_list_01/i }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Hide' }));

    expect(await screen.findByText('List hidden. Restore it in Settings.')).toBeInTheDocument();
    expect(saveVisibility).toHaveBeenCalledWith('list', 10, false);
    expect(screen.queryByText('test_list_01')).not.toBeInTheDocument();
    expect(deleteList).not.toHaveBeenCalled();
  });
  test('when delete is confirmed, it removes the item', async () => {
    deleteList.mockResolvedValueOnce(undefined);
    await renderLists();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /list actions for test_list_01/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /remove/i,
      }),
    );
    await waitFor(() => {
      expect(deleteList).toHaveBeenCalledWith(10, 'original');
    });
    expect(await screen.findByText('List deleted.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('test_list_01')).not.toBeInTheDocument();
    });
  });
  test('when delete fails, it shows an error message', async () => {
    deleteList.mockRejectedValueOnce(new Error('HTTP 500'));
    await renderLists();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /list actions for test_list_01/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /remove/i,
      }),
    );
    expect(await screen.findByText('HTTP 500')).toBeInTheDocument();
  });
  test.each(['success', 'failure'])(
    'a late list save %s leaves the newer keyboard drop visible',
    async (outcome) => {
      const first = Promise.withResolvers();
      const latest = createDeferred();
      reorderLists.mockReturnValueOnce(first.promise).mockReturnValueOnce(latest.promise);
      await renderLists();
      await userEvent.click(screen.getByRole('button', { name: 'List actions for test_list_01' }));
      await userEvent.click(screen.getByRole('menuitem', { name: 'Reorder' }));

      await moveFirstRowDown();
      expect(reorderLists).toHaveBeenCalledWith('1', [11, 10]);
      await moveFirstRowDown();
      expect(reorderLists).toHaveBeenCalledTimes(1);
      expect(screen.getAllByRole('button', { name: /^Drag / })[0]).toHaveAccessibleName(
        'Drag test_list_01',
      );

      await act(async () => {
        if (outcome === 'success') first.resolve([listFixtures[1], listFixtures[0]]);
        else first.reject(new Error('Earlier failure'));
      });
      expect(screen.queryByText('Earlier failure')).not.toBeInTheDocument();
      expect(reorderLists).toHaveBeenLastCalledWith('1', [10, 11]);
      expect(screen.getAllByRole('button', { name: /^Drag / })[0]).toHaveAccessibleName(
        'Drag test_list_01',
      );
      await act(async () => latest.resolve(listFixtures));
    },
  );
  test('when reorder mode is opened, it shows drag handles and hides row actions and add', async () => {
    await renderLists();
    expect(
      screen.queryByRole('button', {
        name: /list page actions/i,
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('list-list')).toBeVisible();
    expect(screen.getByTestId('list-row-10')).toHaveStyle({ minHeight: '48px' });
    const normalRowStartPixels = collectRowStartPixels(screen.getByTestId('list-list'), [
      'list-row-10',
      'list-row-11',
    ]);
    await userEvent.click(
      await screen.findByRole('button', {
        name: /list actions for test_list_01/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /^reorder$/i,
      }),
    );
    expect(
      screen.getByRole('heading', {
        name: /reorder lists/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('list-reorder-list')).toBeVisible();
    const reorderRowStartPixels = collectRowStartPixels(screen.getByTestId('list-reorder-list'), [
      'list-reorder-row-10',
      'list-reorder-row-11',
    ]);
    expect([
      reorderRowStartPixels['list-reorder-row-10'],
      reorderRowStartPixels['list-reorder-row-11'],
    ]).toEqual([normalRowStartPixels['list-row-10'], normalRowStartPixels['list-row-11']]);
    expect(screen.getByTestId('list-drag-handle-10')).toBeInTheDocument();
    expect(screen.getByTestId('list-drag-handle-10').style.touchAction).toBe('none');
    expect(screen.getByTestId('list-drag-handle-11')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: /list actions for test_list_01/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: /add list/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: /done reordering/i,
      }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', {
        name: /done reordering/i,
      }),
    );
    expect(
      screen.getByRole('heading', {
        name: 'test_board_01',
      }),
    ).toBeInTheDocument();
  });
  test('when an item is clicked, it navigates to the expected route', async () => {
    await renderLists();
    await userEvent.click(await screen.findByText('test_list_01'));
    expect(mockNavigate).toHaveBeenCalledWith('/board/1/list/10', {
      state: {
        from: '/board/1',
        boardName: 'test_board_01',
        listName: 'test_list_01',
      },
    });
  });
  test('when the boardId changes, it refetches the lists', async () => {
    const { rerender } = renderWithProviders(<BoardListsPage setAppBarHeader={vi.fn()} />);
    await waitFor(() => {
      expect(fetchListsApi).toHaveBeenCalledWith('1');
    });
    mockUseParams.mockReturnValue({
      boardId: '2',
    });
    fetchListsApi.mockResolvedValueOnce([]);
    rerender(<BoardListsPage setAppBarHeader={vi.fn()} />);
    await waitFor(() => {
      expect(fetchListsApi).toHaveBeenCalledWith('2');
    });
  });
  test('when a mobile user pulls down from the top, it refreshes the lists', async () => {
    setMobilePullViewport();
    await renderLists();
    const list = screen.getByTestId('list-list');
    fireEvent.touchStart(list, {
      touches: [
        {
          clientX: 120,
          clientY: 20,
        },
      ],
    });
    fireEvent.touchMove(list, {
      touches: [
        {
          clientX: 124,
          clientY: 112,
        },
      ],
    });
    expect(
      await screen.findByRole('status', {
        name: /release to refresh/i,
      }),
    ).toBeInTheDocument();
    fireEvent.touchEnd(list, {
      changedTouches: [
        {
          clientX: 124,
          clientY: 112,
        },
      ],
    });
    await waitFor(() => {
      expect(fetchListsApi).toHaveBeenCalledTimes(2);
    });
  });
  test('when a mobile refresh is pending, it keeps existing lists visible', async () => {
    setMobilePullViewport();
    await renderLists();
    const deferred = createDeferred();
    fetchListsApi.mockReturnValueOnce(deferred.promise);
    const list = screen.getByTestId('list-list');
    fireEvent.touchStart(list, {
      touches: [
        {
          clientX: 120,
          clientY: 20,
        },
      ],
    });
    fireEvent.touchMove(list, {
      touches: [
        {
          clientX: 124,
          clientY: 112,
        },
      ],
    });
    fireEvent.touchEnd(list, {
      changedTouches: [
        {
          clientX: 124,
          clientY: 112,
        },
      ],
    });
    await waitFor(() => {
      expect(fetchListsApi).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByText('test_list_01')).toBeInTheDocument();
    expect(screen.getByText('test_list_02')).toBeInTheDocument();
    expect(screen.queryByText(/^loading/i)).not.toBeInTheDocument();
    deferred.resolve([
      {
        id: 12,
        name: 'test_list_03',
      },
    ]);
    expect(await screen.findByText('test_list_03')).toBeInTheDocument();
  });
  test('when a mobile refresh fails, it keeps existing lists visible with the error', async () => {
    setMobilePullViewport();
    await renderLists();
    fetchListsApi.mockRejectedValueOnce(new Error('HTTP 500'));
    const list = screen.getByTestId('list-list');
    fireEvent.touchStart(list, {
      touches: [
        {
          clientX: 120,
          clientY: 20,
        },
      ],
    });
    fireEvent.touchMove(list, {
      touches: [
        {
          clientX: 124,
          clientY: 112,
        },
      ],
    });
    fireEvent.touchEnd(list, {
      changedTouches: [
        {
          clientX: 124,
          clientY: 112,
        },
      ],
    });
    expect(await screen.findByText('Couldn’t load lists.')).toBeInTheDocument();
    expect(screen.getByText('test_list_01')).toBeInTheDocument();
    expect(screen.getByText('test_list_02')).toBeInTheDocument();
  });
  test('when a mobile user pulls down from a list row, it refreshes the lists', async () => {
    setMobilePullViewport();
    await renderLists();
    const rowButton = screen.getByTestId('list-row-button-10');
    fireEvent.touchStart(rowButton, {
      touches: [
        {
          clientX: 120,
          clientY: 20,
        },
      ],
    });
    fireEvent.touchMove(rowButton, {
      touches: [
        {
          clientX: 122,
          clientY: 112,
        },
      ],
    });
    expect(
      await screen.findByRole('status', {
        name: /release to refresh/i,
      }),
    ).toBeInTheDocument();
    fireEvent.touchEnd(rowButton, {
      changedTouches: [
        {
          clientX: 122,
          clientY: 112,
        },
      ],
    });
    await waitFor(() => {
      expect(fetchListsApi).toHaveBeenCalledTimes(2);
    });
  });
  test('when a mobile user pulls down from page whitespace, it refreshes the lists', async () => {
    setMobilePullViewport();
    await renderLists();
    const surface = screen.getByRole('main');
    fireEvent.touchStart(surface, {
      touches: [
        {
          clientX: 20,
          clientY: 20,
        },
      ],
    });
    fireEvent.touchMove(surface, {
      touches: [
        {
          clientX: 22,
          clientY: 112,
        },
      ],
    });
    fireEvent.touchEnd(surface, {
      changedTouches: [
        {
          clientX: 22,
          clientY: 112,
        },
      ],
    });
    await waitFor(() => {
      expect(fetchListsApi).toHaveBeenCalledTimes(2);
    });
  });
  test('when editing a list, pull down does not refresh', async () => {
    setMobilePullViewport();
    await renderLists();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /list actions for test_list_01/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    );
    const input = screen.getByRole('textbox');
    fireEvent.touchStart(input, {
      touches: [
        {
          clientX: 120,
          clientY: 20,
        },
      ],
    });
    fireEvent.touchMove(input, {
      touches: [
        {
          clientX: 120,
          clientY: 120,
        },
      ],
    });
    fireEvent.touchEnd(input, {
      changedTouches: [
        {
          clientX: 120,
          clientY: 120,
        },
      ],
    });
    await waitFor(() => {
      expect(fetchListsApi).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
