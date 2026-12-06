import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import ListTasksPage from './ListTasksPage';
import { taskFixtures, boardFixtures } from '../../test-helpers/fixtures';
import { collectRowStartPixels } from '../../test-helpers/layout';
import {
  createDeferred,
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
  return <div data-testid="location">{location.pathname}</div>;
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
function renderWithTaskModal() {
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
  beforeAll(() => import('../../components/boards/TaskDetailsDialog'));

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.setItem('accessToken', 'token');
    mockUseParams.mockReturnValue({
      boardId: '1',
      listId: '5',
    });
    fetchTasks.mockResolvedValue(taskFixtures);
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
    expect(await screen.findByText(/no tasks found/i)).toBeInTheDocument();
  });
  test('activating a loaded list updates the header without fetching its data again', async () => {
    const setAppBarHeader = vi.fn();
    const { rerender } = render(
      <ListTasksPage active={false} setAppBarHeader={setAppBarHeader} />,
      {
        wrapper: MemoryRouter,
      },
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
    expect(await screen.findByText('Error: Error: HTTP 500')).toBeInTheDocument();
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
        name: /add new/i,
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
        name: /add new/i,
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
      expect(updateTask).toHaveBeenCalledWith(101, {
        text: 'test_task_01 Updated',
      });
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
    const checkbox = screen.getByRole('checkbox', {
      name: /mark test_task_01 complete/i,
    });
    await userEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    await waitFor(() => {
      expect(updateTask).toHaveBeenCalledWith(101, {
        status: 'Complete',
      });
    });
    expect(screen.getByText('test_task_01')).toHaveStyle('text-decoration: line-through');
  });
  test('when delete is confirmed, it removes the item', async () => {
    deleteTask.mockResolvedValueOnce(undefined);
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
    await waitFor(() => {
      expect(deleteTask).toHaveBeenCalledWith(101);
    });
    await waitFor(() => {
      expect(screen.queryByText('test_task_01')).not.toBeInTheDocument();
    });
  });
  test('with the modal off, tapping the title completes and reopens the task', async () => {
    updateTask.mockImplementation(async (id, fields) => ({ id, ...fields }));
    await renderTaskPage();
    const title = screen.getByText('test_task_01');
    const checkbox = screen.getByRole('checkbox', { name: /mark test_task_01 complete/i });
    await userEvent.click(title);
    expect(updateTask).toHaveBeenCalledTimes(1);
    expect(updateTask).toHaveBeenLastCalledWith(101, { status: 'Complete' });
    expect(title).toHaveStyle('text-decoration: line-through');
    expect(checkbox).toBeChecked();
    await userEvent.click(title);
    expect(updateTask).toHaveBeenCalledTimes(2);
    expect(updateTask).toHaveBeenLastCalledWith(101, { status: 'Not Started' });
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
    await user.click(await screen.findByRole('button', { name: 'View test_task_01' }));
    expect(await screen.findByRole('dialog', { name: 'Task details' })).toBeVisible();
    expect(updateTask).not.toHaveBeenCalled();
  });

  test('a title tap uses the saved switch immediately while the checklist refreshes', async () => {
    const setAppBarHeader = vi.fn();
    const { rerender } = render(<ListTasksPage setAppBarHeader={setAppBarHeader} />, {
      wrapper: MemoryRouter,
    });
    await screen.findByText('test_task_01');
    const refreshing = createDeferred();
    fetchSettings.mockReturnValueOnce(refreshing.promise);
    const preferences = { auto_hide_timing: 'off', descriptive_task_modal: true };
    rerender(<ListTasksPage setAppBarHeader={setAppBarHeader} settingsUpdate={{ preferences }} />);
    await userEvent.click(screen.getByRole('button', { name: 'View test_task_01' }));
    expect(await screen.findByRole('dialog', { name: 'Task details' })).toBeVisible();
    expect(updateTask).not.toHaveBeenCalled();
    await act(async () => refreshing.resolve(preferences));
  });

  test('enabling the modal opens task details in place without changing completion', async () => {
    await renderWithTaskModal();
    const locationBefore = screen.getByTestId('location').textContent;
    await userEvent.click(await screen.findByText('test_task_01'));
    const detail = await screen.findByRole('dialog', { name: 'Task details' });
    const dueDate = within(detail).getByRole('group', { name: 'Due date' });
    expect(within(dueDate).getByRole('spinbutton', { name: 'Month' })).not.toHaveAttribute(
      'aria-valuenow',
    );
    expect(within(detail).getByRole('combobox', { name: 'Priority' })).toHaveTextContent(
      'No priority',
    );
    expect(within(detail).getByText('Unassigned')).toBeVisible();
    expect(within(detail).queryByText('Closed by')).not.toBeInTheDocument();
    expect(within(detail).getByRole('textbox', { name: /title/i })).toHaveValue('test_task_01');
    expect(within(detail).getByRole('button', { name: 'Ticket Record' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByTestId('location')).toHaveTextContent(locationBefore);
    expect(updateTask).not.toHaveBeenCalled();
  });
  test('when reorder mode is opened, it shows drag handles and hides task actions and add', async () => {
    await renderTaskPage();
    expect(
      screen.queryByRole('button', {
        name: /tasks page actions/i,
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('task-list')).toHaveStyle('gap: 8px');
    expect(screen.getByTestId('task-row-101')).toHaveStyle({ minHeight: '42px' });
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
    expect(screen.getByTestId('task-reorder-list')).toHaveStyle('gap: 8px');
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
        name: /add new/i,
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
    expect(await screen.findByText('Error: Error: HTTP 500')).toBeInTheDocument();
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
        name: /add new/i,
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
    await renderWithTaskModal();
    const titles = within(screen.getByTestId('task-list'))
      .getAllByRole('button', { name: /^view /i })
      .map((row) => row.getAttribute('aria-label'));
    expect(titles).toEqual(['View Someday', 'View Scheduled']);
    const scheduled = screen.getByRole('button', { name: 'View Scheduled' });
    expect(scheduled).toHaveTextContent(/^Scheduled$/);
    expect(screen.queryByText('Lee Mason')).not.toBeInTheDocument();
    await userEvent.click(scheduled);
    const detail = await screen.findByRole('dialog', { name: 'Task details' });
    expect(within(detail).getByText('Lee Mason')).toBeVisible();
    const dueDate = within(detail).getByRole('group', { name: 'Due date' });
    expect(within(dueDate).getByRole('spinbutton', { name: 'Month' })).toHaveTextContent('02');
    expect(within(dueDate).getByRole('spinbutton', { name: 'Day' })).toHaveTextContent('29');
    expect(within(dueDate).getByRole('spinbutton', { name: 'Year' })).toHaveTextContent('2028');
    expect(within(detail).queryByLabelText('Due time')).not.toBeInTheDocument();
    await userEvent.click(within(detail).getByRole('button', { name: 'Close' }));
    await userEvent.click(screen.getByRole('button', { name: 'Task actions for Scheduled' }));
    const menu = within(screen.getByRole('menu'));
    expect(menu.getByRole('menuitem', { name: 'Reorder' })).toBeVisible();
    expect(menu.queryByRole('menuitem', { name: 'Sort by due date' })).not.toBeInTheDocument();
  });

  test('creates with details and saves individual dropdown and text edits in place', async () => {
    const members = [
      { id: 4, display_name: 'Alex' },
      { id: 8, display_name: 'Lee Mason' },
    ];
    fetchBoardApi.mockResolvedValue({ ...boardFixtures[0], eligible_assignees: members });
    let saved = { id: 110, status: 'Not Started' };
    function persist(fields) {
      saved = { ...saved, ...fields };
      return Promise.resolve({
        ...saved,
        assignee_name: members.find((m) => m.id === saved.assignee)?.display_name ?? null,
      });
    }
    createTask.mockImplementationOnce((_list, fields) => persist(fields));
    updateTask.mockImplementation((_id, fields) => persist(fields));
    const choose = async (label, name) => {
      await userEvent.click(screen.getByRole('combobox', { name: label }));
      await userEvent.click(screen.getByRole('option', { name }));
    };
    await renderWithTaskModal();
    await userEvent.click(screen.getByRole('button', { name: /add new/i }));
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
    await choose('Priority', 'High');
    expect(createTask).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Add task' }));
    expect(createTask).toHaveBeenCalledWith('5', {
      text: 'Review draft',
      description: 'Letter to the board',
      due_date: `${year}-02-01`,
      assignee: 8,
      priority: 'High',
    });
    await userEvent.click(screen.getByRole('button', { name: 'View Review draft' }));
    const savedDueDate = screen.getByRole('group', { name: 'Due date' });
    expect(within(savedDueDate).getByRole('spinbutton', { name: 'Day' })).toHaveAttribute(
      'aria-valuenow',
      '1',
    );
    expect(screen.getByRole('combobox', { name: 'Priority' })).toHaveTextContent('High');
    await choose('Priority', 'Medium');
    expect(updateTask).toHaveBeenLastCalledWith(110, { priority: 'Medium' });
    await choose('Priority', 'No priority');
    expect(updateTask).toHaveBeenLastCalledWith(110, { priority: null });
    await choose('Assignee', 'Alex');
    expect(updateTask).toHaveBeenLastCalledWith(110, { assignee: 4 });
    await choose('Status', 'In Progress');
    expect(updateTask).toHaveBeenLastCalledWith(110, { status: 'In Progress' });
    await choose('Assignee', 'Unassigned');
    expect(updateTask).toHaveBeenLastCalledWith(110, { assignee: null });
    await userEvent.clear(screen.getByLabelText('Description'));
    await userEvent.tab();
    expect(updateTask).toHaveBeenLastCalledWith(110, { description: '' });
    await userEvent.click(screen.getByRole('button', { name: 'Open due date calendar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Clear date' }));
    await waitFor(() => expect(updateTask).toHaveBeenLastCalledWith(110, { due_date: null }));
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('keeps a second selection in order while saving and waits before closing', async () => {
    const original = { ...taskFixtures[0], status: 'Not Started' };
    fetchTasks.mockResolvedValue([original]);
    const first = createDeferred(),
      second = createDeferred();
    updateTask.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    await renderWithTaskModal();
    await userEvent.click(screen.getByRole('button', { name: 'View test_task_01' }));
    const select = await screen.findByRole('combobox', { name: 'Status' });
    await userEvent.click(select);
    await userEvent.click(screen.getByRole('option', { name: 'In Progress' }));
    await userEvent.click(select);
    await userEvent.click(screen.getByRole('option', { name: 'Not Started' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(updateTask).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog')).toBeVisible();
    await act(async () => first.resolve({ ...original, status: 'In Progress' }));
    expect(updateTask).toHaveBeenLastCalledWith(original.id, { status: 'Not Started' });
    await act(async () => second.resolve(original));
    expect(updateTask).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('shows the current assignment and roster after a member is removed', async () => {
    const owner = { id: 1, display_name: 'Owner' };
    fetchBoardApi.mockResolvedValue({
      ...boardFixtures[0],
      eligible_assignees: [owner, { id: 8, display_name: 'Lee Mason' }],
    });
    fetchTasks.mockResolvedValue([{ ...taskFixtures[0], assignee: 8, assignee_name: 'Lee Mason' }]);
    const { unmount } = await renderWithTaskModal();
    await userEvent.click(screen.getByRole('button', { name: 'View test_task_01' }));
    expect(await screen.findByRole('combobox', { name: 'Assignee' })).toHaveTextContent(
      'Lee Mason',
    );
    unmount();
    fetchBoardApi.mockResolvedValue({ ...boardFixtures[0], eligible_assignees: [owner] });
    fetchTasks.mockResolvedValue([{ ...taskFixtures[0], assignee: null, assignee_name: null }]);
    await renderTaskPage();
    await userEvent.click(screen.getByRole('button', { name: 'View test_task_01' }));
    const assignee = screen.getByRole('combobox', { name: 'Assignee' });
    expect(assignee).toHaveTextContent('Unassigned');
    await userEvent.click(assignee);
    expect(screen.getAllByRole('option')).toHaveLength(2);
    expect(screen.getByRole('option', { name: 'Owner' })).toBeVisible();
  });

  test('refreshes the roster on open and can discard a rejected assignment', async () => {
    await renderWithTaskModal();
    fetchBoardApi.mockResolvedValue({
      ...boardFixtures[0],
      eligible_assignees: [{ id: 8, display_name: 'Lee Mason' }],
    });
    await userEvent.click(screen.getByRole('button', { name: 'View test_task_01' }));
    updateTask.mockRejectedValueOnce(new Error('Choose a member of this board.'));
    await userEvent.click(await screen.findByRole('combobox', { name: 'Assignee' }));
    await userEvent.click(screen.getByRole('option', { name: 'Lee Mason' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a member of this board.');
    expect(screen.getByLabelText(/title/i)).toHaveValue('test_task_01');
    await userEvent.click(screen.getByRole('button', { name: 'Discard edits' }));
    expect(screen.getByRole('combobox', { name: 'Assignee' })).toHaveTextContent('Unassigned');
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('refreshes the open ticket record when a pending completion is confirmed', async () => {
    const task = taskFixtures[0];
    fetchTasks.mockResolvedValue([task]);
    const pending = createDeferred();
    updateTask.mockReturnValueOnce(pending.promise);
    await renderWithTaskModal();
    await userEvent.click(screen.getByRole('checkbox', { name: /mark test_task_01 complete/i }));
    await userEvent.click(screen.getByRole('button', { name: 'View test_task_01' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ticket Record' }));

    await act(async () => {
      pending.resolve({ ...task, status: 'Complete', completed_by_name: 'Maya Lane' });
    });
    expect(screen.getByRole('definition', { name: 'Closed by' })).toHaveTextContent('Maya Lane');
  });

  test('when create fails, it shows an error message', async () => {
    createTask.mockRejectedValueOnce(new Error('HTTP 500'));
    await renderTaskPage();
    await userEvent.click(
      screen.getByRole('button', {
        name: /add new/i,
      }),
    );
    const input = screen.getByPlaceholderText(/new task/i);
    await userEvent.type(input, 'test_task_03{enter}');
    expect(await screen.findByText('Error: Error: HTTP 500')).toBeInTheDocument();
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
    expect(await screen.findByText('Error: Error: HTTP 500')).toBeInTheDocument();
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
    expect(await screen.findByText('Error: Error: HTTP 500')).toBeInTheDocument();
  });
  test('when the last task is gone, the empty row keeps Add New at one complete task-item height', async () => {
    fetchTasks.mockResolvedValueOnce([]);
    await renderTaskPage();
    expect(await screen.findByText(/no tasks found/i)).toBeInTheDocument();
    expect(screen.getByTestId('task-empty-state')).toHaveStyle({
      minHeight: '52px',
      boxSizing: 'border-box',
    });
    expect(
      screen.getByRole('button', {
        name: /add new/i,
      }),
    ).toBeInTheDocument();
  });
  test('when a mobile user pulls down from a task title, it refreshes without checking it off', async () => {
    setMobilePullViewport();
    fetchSettings.mockResolvedValue({ auto_hide_timing: 'off', descriptive_task_modal: false });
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
    expect(screen.getByRole('checkbox', { name: 'Mark test_task_01 complete' })).not.toBeChecked();
  });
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
    expect(await screen.findByText('Error: Error: HTTP 500')).toBeInTheDocument();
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
