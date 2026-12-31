// @vitest-environment node

import {
  fetchSettings,
  saveSettings,
  fetchBoards,
  fetchBoard,
  createBoard,
  updateBoard,
  deleteBoard,
  fetchLists,
  fetchList,
  createList,
  updateList,
  deleteList,
  reorderLists,
  fetchTasks,
  createTask,
  updateTask,
  deleteTask,
  reorderTasks,
} from './notoliApiClient';
import { apiFetch } from '../http/requestClient';
vi.mock('../http/requestClient', () => ({
  apiFetch: vi.fn(),
}));
describe('notoliApiClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiFetch.mockResolvedValue(Response.json({ id: 1 }));
  });
  test('loads and saves the account settings object', async () => {
    const settings = { auto_hide_timing: '5m', descriptive_task_modal: true };
    apiFetch.mockResolvedValueOnce(Response.json(settings));
    await expect(fetchSettings()).resolves.toEqual(settings);
    apiFetch.mockResolvedValueOnce(Response.json(settings));
    await expect(saveSettings({ descriptive_task_modal: true })).resolves.toEqual(settings);
    expect(apiFetch).toHaveBeenLastCalledWith(
      '/api/settings/',
      expect.objectContaining({ method: 'PATCH', body: '{"descriptive_task_modal":true}' }),
    );
  });

  test.each([
    ['loading', fetchSettings],
    ['saving', () => saveSettings({ auto_hide_timing: '5m' })],
  ])('%s settings rejects a successful response containing JSON null', async (_action, request) => {
    apiFetch.mockResolvedValueOnce(Response.json(null));
    await expect(request()).rejects.toThrow('Invalid settings response.');
  });

  test('fetchBoards returns parsed board data', async () => {
    const boards = [{ id: 3, name: 'Alpha' }];
    apiFetch.mockResolvedValueOnce(Response.json(boards));

    await expect(fetchBoards()).resolves.toEqual(boards);
    expect(apiFetch).toHaveBeenCalledWith('/api/boards/', undefined);
  });

  test('fetchBoards keeps the HTTP status and server message', async () => {
    apiFetch.mockResolvedValueOnce(
      Response.json({ detail: 'Boards are unavailable.' }, { status: 503 }),
    );
    await expect(fetchBoards()).rejects.toMatchObject({
      message: 'Boards are unavailable.',
      status: 503,
    });
  });

  test('when fetching a board, it calls the board endpoint', async () => {
    await fetchBoard(3);
    expect(apiFetch).toHaveBeenCalledWith('/api/boards/3/', undefined);
  });
  test('when creating a board, it posts JSON', async () => {
    await createBoard({
      name: 'Alpha',
    });
    expect(apiFetch).toHaveBeenCalledWith('/api/boards/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Alpha',
      }),
    });
  });
  test('when updating a board, it patches JSON', async () => {
    await updateBoard(3, { name: 'Beta' }, 'timestamp');
    expect(apiFetch).toHaveBeenCalledWith('/api/boards/3/', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Beta', expected_updated_at: 'timestamp' }),
    });
  });
  test('when deleting a board, it deletes', async () => {
    apiFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(deleteBoard(3, 'original')).resolves.toBeUndefined();
    expect(apiFetch).toHaveBeenCalledWith('/api/boards/3/?expected_revision=original', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
      },
    });
  });
  test('when fetching lists, it calls the board query endpoint', async () => {
    await fetchLists(9);
    expect(apiFetch).toHaveBeenCalledWith('/api/lists/?board=9', undefined);
  });
  test('when fetching a list, it calls the list endpoint', async () => {
    await fetchList(5);
    expect(apiFetch).toHaveBeenCalledWith('/api/lists/5/', undefined);
  });
  test('when creating a list, it posts JSON', async () => {
    await createList(9, {
      name: 'List',
    });
    expect(apiFetch).toHaveBeenCalledWith('/api/lists/?board=9', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'List',
      }),
    });
  });
  test('when updating a list, it patches JSON', async () => {
    await updateList(5, { name: 'Updated' }, 'timestamp');
    expect(apiFetch).toHaveBeenCalledWith('/api/lists/5/', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Updated', expected_updated_at: 'timestamp' }),
    });
  });
  test('when deleting a list, it deletes', async () => {
    await deleteList(5, 'original');
    expect(apiFetch).toHaveBeenCalledWith('/api/lists/5/?expected_revision=original', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
      },
    });
  });
  test('shows why a populated list cannot be deleted', async () => {
    const detail = 'Only empty lists can be deleted. Hide this list to keep its tasks.';
    apiFetch.mockResolvedValueOnce(Response.json({ detail }, { status: 400 }));
    await expect(deleteList(5, 'original')).rejects.toThrow(detail);
  });
  test('when reordering lists, it patches the reorder endpoint', async () => {
    await reorderLists(9, [11, 10]);
    expect(apiFetch).toHaveBeenCalledWith('/api/lists/reorder/', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        board: 9,
        ordered_ids: [11, 10],
      }),
    });
  });
  test('fetchTasks reads existing tasks as tasks with text', async () => {
    apiFetch.mockResolvedValueOnce(
      Response.json([{ id: 2, text: 'Hello', status: 'Not Started' }]),
    );

    await expect(fetchTasks(7)).resolves.toEqual([{ id: 2, text: 'Hello', status: 'Not Started' }]);
    expect(apiFetch).toHaveBeenCalledWith('/api/tasks/?list=7&status=all', undefined);
  });

  test('createTask sends the task fields and list and returns the created task', async () => {
    apiFetch.mockResolvedValueOnce(Response.json({ id: 2, text: 'Hello' }));

    const fields = {
      text: 'Hello',
      description: 'Context',
      due_date: '2028-02-29',
      assignee: 12,
    };
    await expect(createTask(7, fields)).resolves.toEqual({ id: 2, text: 'Hello' });
    expect(apiFetch).toHaveBeenCalledWith('/api/tasks/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, list: 7 }),
    });
  });

  test.each([{ text: 'Updated' }, { status: 'Complete' }, { due_date: null, assignee: null }])(
    'updateTask sends the reviewed revision with the supplied fields %o',
    async (changes) => {
      const updated = { id: 2, text: 'Original', status: 'Not Started', ...changes };
      apiFetch.mockResolvedValueOnce(Response.json(updated));

      const revision = '2026-12-18T10:30:00.123456Z';
      await expect(updateTask(2, changes, revision)).resolves.toEqual(updated);
      expect(apiFetch).toHaveBeenCalledWith('/api/tasks/2/', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...changes, expected_updated_at: revision }),
      });
    },
  );

  test('deleteTask deletes through the tasks endpoint', async () => {
    apiFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(deleteTask(2, '2026-12-18T10:30:00+00:00')).resolves.toBeUndefined();
    expect(apiFetch).toHaveBeenCalledWith(
      '/api/tasks/2/?expected_updated_at=2026-12-18T10%3A30%3A00%2B00%3A00',
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      },
    );
  });

  test('deleteTask preserves a conflict for review without retrying', async () => {
    apiFetch.mockResolvedValueOnce(
      Response.json({ detail: 'This task changed.' }, { status: 409 }),
    );
    await expect(deleteTask(2, '2026-12-18T10:30:00Z')).rejects.toMatchObject({
      status: 409,
      message: 'This task changed.',
    });
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  test('reorderTasks returns the reordered tasks using frontend fields', async () => {
    apiFetch.mockResolvedValueOnce(
      Response.json([
        { id: 102, text: 'Second' },
        { id: 101, text: 'First' },
      ]),
    );

    await expect(reorderTasks(7, [102, 101])).resolves.toEqual([
      { id: 102, text: 'Second' },
      { id: 101, text: 'First' },
    ]);
    expect(apiFetch).toHaveBeenCalledWith('/api/tasks/reorder/', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ list: 7, ordered_ids: [102, 101] }),
    });
  });
});
