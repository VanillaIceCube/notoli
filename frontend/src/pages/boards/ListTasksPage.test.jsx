import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import ListTasksPage from './ListTasksPage';
import { taskFixtures, boardFixtures } from '../../test-helpers/fixtures';
import { collectRowStartPixels } from '../../test-helpers/layout';
import {
  createDeferred,
  moveFirstRowDown,
  renderWithProviders,
  waitForLoadingToFinish,
} from '../../test-helpers/utils';
import {
  createTask,
  deleteTask,
  fetchTasks,
  fetchSettings,
  fetchList as fetchListApi,
  fetchBoard as fetchBoardApi,
  reorderTasks,
  updateTask,
} from '../../services/boards/notoliApiClient';
const { mockUseParams } = vi.hoisted(() => ({
  mockUseParams: vi.fn(),
}));
vi.mock('react-router', async () => ({
  ...(await vi.importActual('react-router')),
  useParams: () => mockUseParams(),
}));
vi.mock('../../services/boards/notoliApiClient', () => ({
  createTask: vi.fn(),
  deleteTask: vi.fn(),
  fetchTasks: vi.fn(),
  fetchSettings: vi.fn(),
  fetchList: vi.fn(),
  fetchBoard: vi.fn(),
  reorderTasks: vi.fn(),
  updateTask: vi.fn(),
}));
function LocationDisplay() {
  const location = useLocation();
  return (
    <div data-testid="location" data-from={location.state?.from}>
      {location.pathname}
      {location.search}
    </div>
  );
}
async function renderTaskPage(routeEntries = ['/board/1/list/5']) {
  const setAppBarHeader = vi.fn();
  const view = renderWithProviders(
    <>
      <ListTasksPage setAppBarHeader={setAppBarHeader} />
      <LocationDisplay />
    </>,
    {
      routeEntries,
    },
  );
  await waitFor(() => {
    expect(fetchTasks).toHaveBeenCalledWith('5');
  });
  await waitForLoadingToFinish();
  return {
    ...view,
    setAppBarHeader,
  };
}
function renderWithDescriptiveTasks() {
  fetchSettings.mockResolvedValue({ auto_hide_timing: 'off', descriptive_task_modal: true });
  return renderTaskPage();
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
describe('ListTasksPage', () => {
  // Load the lazy dialog before timed assertions so each test can run in isolation.
  beforeAll(() => import('../../components/boards/TaskEditor'));

  beforeEach(() => {
    vi.clearAllMocks();
    deleteTask.mockReset();
    sessionStorage.setItem('accessToken', 'token');
    mockUseParams.mockReturnValue({
      boardId: '1',
      listId: '5',
    });
    fetchTasks.mockResolvedValue(
      taskFixtures.map((task) => ({ ...task, updated_at: '2026-12-11T09:26:00Z' })),
    );
    fetchSettings.mockResolvedValue({ auto_hide_timing: 'off', descriptive_task_modal: false });
    fetchListApi.mockResolvedValue({
      name: 'List 5',
    });
    fetchBoardApi.mockResolvedValue(boardFixtures[0]);
  });
  test('when the page loads, it shows a loading state', async () => {
    const deferred = createDeferred();
    fetchTasks.mockReturnValueOnce(deferred.promise);
    renderWithProviders(<ListTasksPage setAppBarHeader={vi.fn()} />, {
      routeEntries: ['/board/1/list/5'],
    });
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', {
        name: /^tasks$/i,
      }),
    ).not.toBeInTheDocument();
    deferred.resolve([]);
    expect(await screen.findByText(/no tasks yet/i)).toBeInTheDocument();
  });
  test('activating a loaded list updates the header without fetching its data again', async () => {
    const setAppBarHeader = vi.fn();
    const { rerender } = renderWithProviders(
      <ListTasksPage active={false} setAppBarHeader={setAppBarHeader} />,
    );

    await screen.findByText('test_task_01');
    expect(setAppBarHeader).not.toHaveBeenCalled();
    rerender(<ListTasksPage active setAppBarHeader={setAppBarHeader} />);

    expect(setAppBarHeader).toHaveBeenLastCalledWith('test_board_01');
    expect(fetchTasks).toHaveBeenCalledTimes(1);
    expect(fetchListApi).toHaveBeenCalledTimes(1);
    expect(fetchBoardApi).toHaveBeenCalledTimes(1);
  });
  test('when the list fetch succeeds, it shows the list name as the page title', async () => {
    await renderTaskPage();
    expect(
      screen.getByRole('heading', {
        name: 'List 5',
      }),
    ).toBeInTheDocument();
  });
  test('when the fetch succeeds, it renders the list items', async () => {
    await renderTaskPage();
    expect(await screen.findByText('test_task_01')).toBeInTheDocument();
    expect(screen.getByText('test_task_02')).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', {
        name: /mark test_task_01 complete/i,
      }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('checkbox', {
        name: /mark test_task_02 complete/i,
      }),
    ).toBeChecked();
  });
  test('when the fetch fails, it shows an error message', async () => {
    fetchTasks.mockRejectedValueOnce(new Error('HTTP 500'));
    await renderTaskPage();
    expect(await screen.findByText('Couldn’t load tasks.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('test_task_01')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('turning auto-hide off restores completed tasks in their original order', async () => {
    fetchSettings.mockResolvedValue({ auto_hide_timing: 'immediate' });
    await renderTaskPage();
    await waitFor(() => expect(screen.queryByText('test_task_02')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /show hidden/i })).not.toBeInTheDocument();
    fetchSettings.mockResolvedValue({ auto_hide_timing: 'off' });
    fireEvent.focus(window);
    expect(
      await screen.findByRole('checkbox', { name: /mark test_task_02 complete/i }),
    ).toBeChecked();
    expect(screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual([
      'Mark test_task_01 complete',
      'Mark test_task_02 complete',
    ]);
  });
  test('when the add flow is opened, it shows the input', async () => {
    await renderTaskPage();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add task/i,
      }),
    );
    expect(screen.getByPlaceholderText(/new task/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Details' })).not.toBeInTheDocument();
  });
  test('when a valid add is submitted, it creates and renders the new item', async () => {
    createTask.mockResolvedValueOnce({
      id: 103,
      text: 'test_task_03',
    });
    await renderTaskPage();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add task/i,
      }),
    );
    const input = screen.getByPlaceholderText(/new task/i);
    await userEvent.type(input, 'test_task_03{enter}');
    await waitFor(() => {
      expect(createTask).toHaveBeenCalledWith('5', { text: 'test_task_03' });
    });
    expect(await screen.findByText('test_task_03')).toBeInTheDocument();
  });
  test('when rename is opened, it shows the edit input prefilled', async () => {
    await renderTaskPage();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /task actions for test_task_01/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    );
    const input = screen.getByRole('textbox');
    expect(input).toHaveValue('test_task_01');
  });
  test('when row actions are opened, edit, reorder, and delete actions include icons', async () => {
    await renderTaskPage();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /task actions for test_task_01/i,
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
    updateTask.mockResolvedValueOnce({
      id: 101,
      text: 'test_task_01 Updated',
      status: 'Not Started',
    });
    await renderTaskPage();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /task actions for test_task_01/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    );
    const input = screen.getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, 'test_task_01 Updated{enter}');
    await waitFor(() => {
      expect(updateTask).toHaveBeenCalledWith(
        101,
        {
          text: 'test_task_01 Updated',
        },
        '2026-12-11T09:26:00Z',
      );
    });
    expect(await screen.findByText('test_task_01 Updated')).toBeInTheDocument();
  });
  test('when a checkbox is toggled, it updates the status immediately', async () => {
    updateTask.mockResolvedValueOnce({
      id: 101,
      text: 'test_task_01',
      status: 'Complete',
    });
    await renderTaskPage();
    expect(screen.queryByText(/List · .* complete/)).not.toBeInTheDocument();
    const checkbox = screen.getByRole('checkbox', {
      name: /mark test_task_01 complete/i,
    });
    await userEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    await waitFor(() => {
      expect(updateTask).toHaveBeenCalledWith(
        101,
        {
          status: 'Complete',
        },
        '2026-12-11T09:26:00Z',
      );
    });
    expect(screen.getByText('test_task_01')).toHaveStyle('text-decoration: line-through');
  });
  async function chooseTaskAction(user, action, title = 'test_task_01') {
    await user.click(await screen.findByRole('button', { name: 'Task actions for ' + title }));
    await user.click(await screen.findByRole('menuitem', { name: action }));
  }

  const latest = {
    id: 101,
    text: 'New version',
    status: 'Not Started',
    updated_at: '2026-12-11T10:00:00Z',
  };
  const rejected = (status) => Object.assign(new Error('Request failed'), { status });

  test('a stale rename keeps the draft until closed and reopens with the refreshed revision', async () => {
    const user = userEvent.setup();
    await renderTaskPage();
    await chooseTaskAction(user, 'Rename');
    fetchTasks.mockResolvedValueOnce([latest]);
    updateTask
      .mockRejectedValueOnce(rejected(409))
      .mockResolvedValueOnce({ ...latest, text: 'New version edited' });
    const input = await screen.findByRole('textbox', { name: 'Task title' });
    await user.type(input, ' edited{enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This task changed while you were editing. Close this draft and reopen it to review the latest changes.',
    );
    expect(input).toHaveValue('test_task_01 edited');
    await user.keyboard('{Enter}');
    expect(updateTask).toHaveBeenCalledExactlyOnceWith(
      101,
      { text: 'test_task_01 edited' },
      '2026-12-11T09:26:00Z',
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await chooseTaskAction(user, 'Rename', latest.text);
    await user.type(await screen.findByDisplayValue(latest.text), ' edited{enter}');
    expect(updateTask).toHaveBeenLastCalledWith(
      101,
      { text: 'New version edited' },
      latest.updated_at,
    );
    expect(await screen.findByText('New version edited')).toBeVisible();
  });

  test('auto-hide cannot hide a draft when another user completes its task', async () => {
    fetchSettings.mockResolvedValue({ auto_hide_timing: 'immediate' });
    const user = userEvent.setup();
    await renderTaskPage();
    await chooseTaskAction(user, 'Rename');
    fetchTasks.mockResolvedValueOnce([{ ...latest, status: 'Complete' }]);
    updateTask.mockRejectedValueOnce(rejected(409));
    await user.type(await screen.findByRole('textbox', { name: 'Task title' }), ' draft{enter}');
    expect(await screen.findByDisplayValue('test_task_01 draft')).toBeVisible();
    await user.keyboard('{Escape}');
    expect(await screen.findByText('No visible tasks.')).toBeInTheDocument();
  });

  test('a stale completion refreshes without applying the checkbox again', async () => {
    await renderTaskPage();
    fetchTasks.mockResolvedValueOnce([latest]);
    updateTask.mockRejectedValueOnce(rejected(409));
    await userEvent.click(screen.getByRole('checkbox', { name: /mark test_task_01 complete/i }));
    expect(await screen.findByText('This task changed. Review it before updating.')).toBeVisible();
    expect(
      await screen.findByRole('checkbox', { name: /mark New version complete/i }),
    ).not.toBeChecked();
    expect(updateTask).toHaveBeenCalledTimes(1);
  });

  test('Remove deletes immediately using the displayed revision without a dialog', async () => {
    const user = userEvent.setup();
    const removal = createDeferred();
    deleteTask.mockReturnValueOnce(removal.promise);
    await renderTaskPage();
    await chooseTaskAction(user, 'Remove');
    expect(deleteTask).toHaveBeenCalledExactlyOnceWith(101, '2026-12-11T09:26:00Z');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: /task actions for test_task_01/i }),
    ).toBeDisabled();
    await act(async () => removal.resolve());
    expect(await screen.findByText('Task deleted.')).toBeVisible();
    expect(screen.queryByText('test_task_01')).not.toBeInTheDocument();
  });

  test('a stale removal refreshes the list and waits for another Remove on the new version', async () => {
    const user = userEvent.setup();
    await renderTaskPage();
    fetchTasks.mockResolvedValueOnce([latest]);
    deleteTask.mockRejectedValueOnce(rejected(409)).mockResolvedValueOnce(undefined);
    await chooseTaskAction(user, 'Remove');
    expect(await screen.findByText('This task changed. Review it before deleting.')).toBeVisible();
    expect(await screen.findByText(latest.text)).toBeVisible();
    expect(deleteTask).toHaveBeenCalledExactlyOnceWith(101, '2026-12-11T09:26:00Z');
    await chooseTaskAction(user, 'Remove', latest.text);
    expect(deleteTask).toHaveBeenCalledTimes(2);
    expect(deleteTask).toHaveBeenLastCalledWith(101, latest.updated_at);
    expect(await screen.findByText('Task deleted.')).toBeVisible();
  });

  test('Retry after a failed conflict refresh only reloads the list', async () => {
    const user = userEvent.setup();
    await renderTaskPage();
    deleteTask.mockRejectedValueOnce(rejected(409));
    fetchTasks.mockRejectedValueOnce(rejected(503)).mockResolvedValueOnce([latest]);
    await chooseTaskAction(user, 'Remove');
    await user.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(latest.text)).toBeVisible();
    expect(deleteTask).toHaveBeenCalledExactlyOnceWith(101, '2026-12-11T09:26:00Z');
  });

  test.each([403, 404])(
    'Remove hides an unavailable task on %i even if refresh fails',
    async (status) => {
      const user = userEvent.setup();
      await renderTaskPage();
      fetchTasks.mockRejectedValueOnce(rejected(status));
      deleteTask.mockRejectedValueOnce(rejected(status));
      await chooseTaskAction(user, 'Remove');
      expect(await screen.findByText('This task is no longer available.')).toBeVisible();
      expect(screen.queryByText('test_task_01')).not.toBeInTheDocument();
      expect(deleteTask).toHaveBeenCalledTimes(1);
    },
  );

  test('a change while the menu is open cannot replace the revision the user saw', async () => {
    const user = userEvent.setup();
    const update = createDeferred();
    await renderTaskPage();
    updateTask.mockReturnValueOnce(update.promise);
    await user.click(screen.getByRole('checkbox', { name: /mark test_task_01 complete/i }));
    await user.click(screen.getByRole('button', { name: /task actions for test_task_01/i }));
    await act(async () => update.resolve(latest));
    fetchTasks.mockResolvedValueOnce([latest]);
    deleteTask.mockRejectedValueOnce(rejected(409));
    await user.click(screen.getByRole('menuitem', { name: 'Remove' }));
    expect(await screen.findByText('This task changed. Review it before deleting.')).toBeVisible();
    expect(deleteTask).toHaveBeenCalledExactlyOnceWith(101, '2026-12-11T09:26:00Z');
  });

  test('with the modal off, tapping the title completes and reopens the task', async () => {
    updateTask.mockImplementation(async (id, fields) => ({ id, ...fields }));
    await renderTaskPage();
    const title = screen.getByText('test_task_01');
    const checkbox = screen.getByRole('checkbox', { name: /mark test_task_01 complete/i });
    await userEvent.click(title);
    expect(updateTask).toHaveBeenCalledTimes(1);
    expect(updateTask).toHaveBeenLastCalledWith(
      101,
      { status: 'Complete' },
      '2026-12-11T09:26:00Z',
    );
    expect(title).toHaveStyle('text-decoration: line-through');
    expect(checkbox).toBeChecked();
    await userEvent.click(title);
    expect(updateTask).toHaveBeenCalledTimes(2);
    expect(updateTask).toHaveBeenLastCalledWith(
      101,
      { status: 'Not Started' },
      '2026-12-11T09:26:00Z',
    );
    expect(checkbox).not.toBeChecked();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('a title tap waits for the initial Descriptive Tasks preference before opening details', async () => {
    const settings = createDeferred();
    fetchSettings.mockReturnValue(settings.promise);
    const user = userEvent.setup();
    await renderTaskPage();

    const checkbox = screen.getByRole('checkbox', { name: 'Mark test_task_01 complete' });
    await user.click(screen.getByText('test_task_01'));
    expect(checkbox).not.toBeChecked();
    expect(updateTask).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await act(async () =>
      settings.resolve({ auto_hide_timing: 'off', descriptive_task_modal: true }),
    );
    await user.click(await screen.findByRole('link', { name: 'View test_task_01' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/board/1/task/101?list=5');
    expect(updateTask).not.toHaveBeenCalled();
  });

  test('a note remembers the same parent list when its URL ends in a slash', async () => {
    fetchSettings.mockResolvedValue({ descriptive_task_modal: true });
    await renderTaskPage(['/board/1/list/5/']);
    await userEvent.click(await screen.findByRole('link', { name: 'View test_task_01' }));
    expect(screen.getByTestId('location')).toHaveAttribute('data-from', '/board/1/list/5');
  });

  test('a title tap uses the saved switch immediately while the checklist refreshes', async () => {
    const setAppBarHeader = vi.fn();
    const { rerender } = renderWithProviders(<ListTasksPage setAppBarHeader={setAppBarHeader} />);
    await screen.findByText('test_task_01');
    const refreshing = createDeferred();
    fetchSettings.mockReturnValueOnce(refreshing.promise);
    const preferences = { auto_hide_timing: 'off', descriptive_task_modal: true };
    rerender(<ListTasksPage setAppBarHeader={setAppBarHeader} settingsUpdate={{ preferences }} />);
    expect(screen.getByRole('link', { name: 'View test_task_01' })).toHaveTextContent(
      'test_task_01',
    );
    expect(updateTask).not.toHaveBeenCalled();
    await act(async () => refreshing.resolve(preferences));
  });

  test('the default checklist hides all note links', async () => {
    await renderTaskPage();
    expect(screen.queryByRole('link', { name: /^View / })).not.toBeInTheDocument();
  });
  test.each(['success', 'failure'])(
    'a late task save %s leaves the newer keyboard drop visible and keeps the hidden slot',
    async (outcome) => {
      const first = Promise.withResolvers();
      const latest = createDeferred();
      const tasks = [...taskFixtures, { id: 103, text: 'Third', status: 'Not Started' }];
      fetchTasks.mockResolvedValue(tasks);
      fetchSettings.mockResolvedValue({ auto_hide_timing: 'immediate' });
      reorderTasks.mockReturnValueOnce(first.promise).mockReturnValueOnce(latest.promise);
      await renderTaskPage();
      await userEvent.click(screen.getByRole('button', { name: 'Task actions for test_task_01' }));
      await userEvent.click(screen.getByRole('menuitem', { name: 'Reorder' }));

      await moveFirstRowDown();
      expect(reorderTasks).toHaveBeenCalledWith('5', [103, 102, 101]);
      await moveFirstRowDown();
      expect(reorderTasks).toHaveBeenCalledTimes(1);
      await act(async () => {
        if (outcome === 'success') first.resolve([tasks[2], tasks[1], tasks[0]]);
        else first.reject(new Error('Earlier failure'));
      });
      expect(reorderTasks).toHaveBeenLastCalledWith('5', [101, 102, 103]);
      expect(screen.queryByText('Earlier failure')).not.toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /^Drag / })[0]).toHaveAccessibleName(
        'Drag test_task_01',
      );
      await act(async () => latest.resolve(tasks));
    },
  );
  test('when reorder mode is opened, it shows drag handles and hides task actions and add', async () => {
    await renderTaskPage();
    expect(
      screen.queryByRole('button', {
        name: /tasks page actions/i,
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('task-list')).toBeVisible();
    expect(screen.getByTestId('task-row-101')).toHaveStyle({ minHeight: '48px' });
    const normalRowStartPixels = collectRowStartPixels(screen.getByTestId('task-list'), [
      'task-row-101',
      'task-row-102',
    ]);
    await userEvent.click(
      await screen.findByRole('button', {
        name: /task actions for test_task_01/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /^reorder$/i,
      }),
    );
    expect(
      screen.getByRole('heading', {
        name: /reorder tasks/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('task-reorder-list')).toBeVisible();
    const reorderRowStartPixels = collectRowStartPixels(screen.getByTestId('task-reorder-list'), [
      'task-reorder-row-101',
      'task-reorder-row-102',
    ]);
    expect([
      reorderRowStartPixels['task-reorder-row-101'],
      reorderRowStartPixels['task-reorder-row-102'],
    ]).toEqual([normalRowStartPixels['task-row-101'], normalRowStartPixels['task-row-102']]);
    expect(screen.getByTestId('task-drag-handle-101')).toBeInTheDocument();
    expect(screen.getByTestId('task-drag-handle-101').style.touchAction).toBe('none');
    expect(screen.getByTestId('task-drag-handle-102')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: /task actions for test_task_01/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: /add task/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: /done reordering/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', {
        name: /mark test_task_01 complete/i,
      }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('checkbox', {
        name: /mark test_task_02 complete/i,
      }),
    ).toBeChecked();
    expect(screen.getByText('test_task_02')).toHaveStyle('text-decoration: line-through');
    expect(screen.getByTestId('task-reorder-row-102')).toHaveStyle('opacity: 0.72');
    await userEvent.click(
      screen.getByRole('button', {
        name: /done reordering/i,
      }),
    );
    expect(
      screen.getByRole('heading', {
        name: 'List 5',
      }),
    ).toBeInTheDocument();
  });
  test('when the board fetch succeeds, it sets the app bar header to the parent board', async () => {
    const setAppBarHeader = vi.fn();
    renderWithProviders(<ListTasksPage setAppBarHeader={setAppBarHeader} />, {
      routeEntries: ['/board/1/list/5'],
    });
    await waitFor(() => {
      expect(fetchBoardApi).toHaveBeenCalledWith('1');
    });
    await waitFor(() => {
      expect(setAppBarHeader).toHaveBeenCalledWith('test_board_01');
    });
    await waitFor(() => {
      expect(document.title).toBe('Notoli - test_board_01 - List 5');
    });
  });
  test('when navigation provides a board name, it sets the app bar header before the fallback request returns', async () => {
    const deferred = createDeferred();
    fetchBoardApi.mockReturnValueOnce(deferred.promise);
    const setAppBarHeader = vi.fn();
    renderWithProviders(<ListTasksPage setAppBarHeader={setAppBarHeader} />, {
      routeEntries: [
        {
          pathname: '/board/1/list/5',
          state: {
            boardName: 'Project board',
            listName: 'Inbox',
          },
        },
      ],
    });
    expect(setAppBarHeader).toHaveBeenCalledWith('Project board');
    expect(document.title).toBe('Notoli - Project board - Inbox');
    await waitForLoadingToFinish();
  });
  test('when the list fetch fails, it shows an error and does not show the old hardcoded title', async () => {
    const deferred = createDeferred();
    fetchTasks.mockReturnValueOnce(deferred.promise);
    fetchListApi.mockRejectedValueOnce(new Error('HTTP 500'));
    const setAppBarHeader = vi.fn();
    renderWithProviders(<ListTasksPage setAppBarHeader={setAppBarHeader} />, {
      routeEntries: ['/board/1/list/5'],
    });
    expect(await screen.findByText('Couldn’t load the list name.')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', {
        name: /^tasks$/i,
      }),
    ).not.toBeInTheDocument();
    await act(async () => {
      deferred.resolve(taskFixtures);
    });
    await waitForLoadingToFinish();
  });
  test('when add is opened and Escape is pressed, it closes the add input', async () => {
    await renderTaskPage();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add task/i,
      }),
    );
    const input = screen.getByPlaceholderText(/new task/i);
    await userEvent.type(input, 'test_task_03{Escape}');
    expect(screen.queryByPlaceholderText(/new task/i)).not.toBeInTheDocument();
  });
  test('when rename is opened and Escape is pressed, it closes the edit input', async () => {
    await renderTaskPage();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /task actions for test_task_01/i,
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
  test('keeps scheduled and assigned rows title-only, opens details on tap, and preserves saved order', async () => {
    fetchTasks.mockResolvedValue([
      { ...taskFixtures[0], text: 'Someday' },
      {
        ...taskFixtures[1],
        text: 'Scheduled',
        assignee: 8,
        assignee_name: 'Lee Mason',
        due_date: '2028-02-29',
      },
    ]);
    await renderWithDescriptiveTasks();
    const titles = within(screen.getByTestId('task-list'))
      .getAllByRole('link', { name: /^view /i })
      .map((row) => row.getAttribute('aria-label'));
    expect(titles).toEqual(['View Someday', 'View Scheduled']);
    const scheduled = screen.getByRole('link', { name: 'View Scheduled' });
    expect(scheduled).toHaveTextContent(/^Scheduled$/);
    expect(screen.queryByText('Lee Mason')).not.toBeInTheDocument();
    expect(scheduled).toHaveAttribute('href', '/board/1/task/102?list=5');
    await userEvent.click(screen.getByRole('button', { name: 'Task actions for Scheduled' }));
    const menu = within(screen.getByRole('menu'));
    expect(menu.getByRole('menuitem', { name: 'Reorder' })).toBeVisible();
    expect(menu.queryByRole('menuitem', { name: 'Sort by due date' })).not.toBeInTheDocument();
  });

  test('creates a note with detailed fields and links the new row to its page', async () => {
    const members = [
      { id: 4, display_name: 'Alex' },
      { id: 8, display_name: 'Lee Mason' },
    ];
    fetchBoardApi.mockResolvedValue({ ...boardFixtures[0], eligible_assignees: members });
    createTask.mockResolvedValueOnce({ id: 110, text: 'Review draft', status: 'Not Started' });
    const choose = async (label, name) => {
      await userEvent.click(screen.getByRole('combobox', { name: label }));
      await userEvent.click(screen.getByRole('option', { name }));
    };
    await renderWithDescriptiveTasks();
    await userEvent.click(screen.getByRole('button', { name: /add task/i }));
    await userEvent.type(screen.getByPlaceholderText(/new task/i), 'Review draft');
    await userEvent.click(screen.getByRole('button', { name: 'Details' }));
    await userEvent.type(await screen.findByLabelText('Description'), 'Letter to the board');
    await userEvent.click(screen.getByRole('button', { name: 'Open due date calendar' }));
    await userEvent.click(screen.getByRole('button', { name: /^Choose year/ }));
    const year = new Date().getFullYear();
    await userEvent.click(screen.getByRole('radio', { name: String(year) }));
    await userEvent.click(screen.getByRole('button', { name: /^Choose month/ }));
    await userEvent.click(screen.getByRole('radio', { name: 'February' }));
    await userEvent.click(
      screen.getByRole('gridcell', { name: new RegExp('February 1, ' + year + '$') }),
    );
    await choose('Assignee', 'Lee Mason');
    expect(screen.getByRole('combobox', { name: 'Priority' })).toHaveTextContent('Medium');
    await choose('Priority', 'Very High');
    expect(createTask).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Add task' }));
    expect(createTask).toHaveBeenCalledWith('5', {
      text: 'Review draft',
      description: 'Letter to the board',
      due_date: `${year}-02-01`,
      assignee: 8,
      priority: 'Very High',
    });
    expect(await screen.findByRole('link', { name: 'View Review draft' })).toHaveAttribute(
      'href',
      '/board/1/task/110?list=5',
    );
  });

  test('when create fails, it shows an error message', async () => {
    createTask.mockRejectedValueOnce(new Error('HTTP 500'));
    await renderTaskPage();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add task/i,
      }),
    );
    const input = screen.getByPlaceholderText(/new task/i);
    await userEvent.type(input, 'test_task_03{enter}');
    expect(await screen.findByText('HTTP 500')).toBeInTheDocument();
  });
  test('when update fails, it shows an error message', async () => {
    updateTask.mockRejectedValueOnce(new Error('HTTP 500'));
    await renderTaskPage();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /task actions for test_task_01/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /rename/i,
      }),
    );
    const input = screen.getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, 'test_task_01 Updated{enter}');
    expect(await screen.findByText('HTTP 500')).toBeInTheDocument();
  });
  test('when delete fails, it shows an error message', async () => {
    deleteTask.mockRejectedValueOnce(new Error('HTTP 500'));
    await renderTaskPage();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /task actions for test_task_01/i,
      }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: /remove/i,
      }),
    );
    expect(await screen.findByText('HTTP 500')).toBeInTheDocument();
  });
  test('when the last task is gone, the empty row keeps Add task at one complete task-item height', async () => {
    fetchTasks.mockResolvedValueOnce([]);
    await renderTaskPage();
    expect(await screen.findByText(/no tasks yet/i)).toBeInTheDocument();
    expect(screen.getByTestId('task-empty-state')).toHaveStyle({
      minHeight: '48px',
      boxSizing: 'border-box',
    });
    expect(
      screen.getByRole('button', {
        name: /add task/i,
      }),
    ).toBeInTheDocument();
  });
  test.each([false, true])(
    'a pull on a task title refreshes without activating it (descriptive tasks %s)',
    async (descriptive) => {
      setMobilePullViewport();
      fetchSettings.mockResolvedValue({
        auto_hide_timing: 'off',
        descriptive_task_modal: descriptive,
      });
      await renderTaskPage();
      const taskTitle = screen.getByText('test_task_01');
      fireEvent.touchStart(taskTitle, {
        touches: [
          {
            clientX: 120,
            clientY: 20,
          },
        ],
      });
      fireEvent.touchMove(taskTitle, {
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
      fireEvent.touchEnd(taskTitle, {
        changedTouches: [
          {
            clientX: 122,
            clientY: 112,
          },
        ],
      });
      await waitFor(() => {
        expect(fetchTasks).toHaveBeenCalledTimes(2);
      });
      expect(
        screen.getByRole('checkbox', { name: 'Mark test_task_01 complete' }),
      ).not.toBeChecked();
      expect(screen.getByTestId('location')).toHaveTextContent('/board/1/list/5');
    },
  );
  test.each(['separator', 'checkbox', 'button'])(
    'pulling between tasks refreshes once when the touch lands on a %s',
    async (role) => {
      setMobilePullViewport();
      await renderWithDescriptiveTasks();
      const list = within(screen.getByTestId('task-list'));
      const target = list.getAllByRole(role)[0];
      fireEvent.touchStart(target, { touches: [{ clientX: 40, clientY: 120 }] });
      fireEvent.touchMove(target, { touches: [{ clientX: 40, clientY: 204 }] });
      expect(await screen.findByRole('status', { name: /release to refresh/i })).toBeVisible();
      expect(fireEvent.touchEnd(target)).toBe(false);
      await waitFor(() => expect(fetchTasks).toHaveBeenCalledTimes(2));
      expect(updateTask).not.toHaveBeenCalled();
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(screen.getByTestId('location')).toHaveTextContent('/board/1/list/5');
    },
  );
  test('when a mobile refresh is pending, it keeps existing tasks visible', async () => {
    setMobilePullViewport();
    await renderTaskPage();
    const deferred = createDeferred();
    fetchTasks.mockReturnValueOnce(deferred.promise);
    const list = screen.getByTestId('task-list');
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
          clientX: 122,
          clientY: 112,
        },
      ],
    });
    fireEvent.touchEnd(list, {
      changedTouches: [
        {
          clientX: 122,
          clientY: 112,
        },
      ],
    });
    await waitFor(() => {
      expect(fetchTasks).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByText('test_task_01')).toBeInTheDocument();
    expect(screen.getByText('test_task_02')).toBeInTheDocument();
    expect(screen.queryByText(/^loading/i)).not.toBeInTheDocument();
    deferred.resolve([
      {
        id: 103,
        text: 'test_task_03',
        status: 'Not Started',
      },
    ]);
    expect(await screen.findByText('test_task_03')).toBeInTheDocument();
  });
  test('when a mobile refresh fails, it keeps existing tasks visible with the error', async () => {
    setMobilePullViewport();
    await renderTaskPage();
    fetchTasks.mockRejectedValueOnce(new Error('HTTP 500'));
    const list = screen.getByTestId('task-list');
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
          clientX: 122,
          clientY: 112,
        },
      ],
    });
    fireEvent.touchEnd(list, {
      changedTouches: [
        {
          clientX: 122,
          clientY: 112,
        },
      ],
    });
    expect(await screen.findByText('Couldn’t load tasks.')).toBeInTheDocument();
    expect(screen.getByText('test_task_01')).toBeInTheDocument();
    expect(screen.getByText('test_task_02')).toBeInTheDocument();
  });
  test('when a mobile user pulls down from page whitespace, it refreshes the tasks', async () => {
    setMobilePullViewport();
    await renderTaskPage();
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
      expect(fetchTasks).toHaveBeenCalledTimes(2);
    });
  });
  test('when editing a task, pull down does not refresh', async () => {
    setMobilePullViewport();
    await renderTaskPage();
    await userEvent.click(
      await screen.findByRole('button', {
        name: /task actions for test_task_01/i,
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
      expect(fetchTasks).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
