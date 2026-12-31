import { apiFetch } from '../http/requestClient';
import { getResponseErrorMessage } from '../http/apiResponse';

const jsonHeaders = { 'Content-Type': 'application/json' };
const deleteOptions = { method: 'DELETE', headers: jsonHeaders };

function jsonRequest(method, payload) {
  return { method, headers: jsonHeaders, body: JSON.stringify(payload) };
}

async function requestNotoli(path, options, errorMessage) {
  const response = await apiFetch(path, options);
  if (!response.ok) {
    const status = response.status;
    const message = errorMessage ? await errorMessage(response) : `HTTP ${status}`;
    throw Object.assign(new Error(message), { status });
  }
  return response;
}

async function requestData(path, options, errorMessage) {
  const response = await requestNotoli(path, options, errorMessage);
  return response.json();
}

async function requestSettings(options) {
  const settings = await requestData('/api/settings/', options);
  if (settings === null || typeof settings !== 'object' || Array.isArray(settings)) {
    throw new Error('Invalid settings response.');
  }
  return settings;
}

export const fetchSettings = () => requestSettings();
export const saveSettings = (changes) => requestSettings(jsonRequest('PATCH', changes));

export const fetchVisibility = () => requestData('/api/settings/visibility/');

export const saveVisibility = (kind, itemId, visible) =>
  requestData(
    '/api/settings/visibility/',
    jsonRequest('PATCH', { kind, item_id: itemId, visible }),
  );

export const fetchBoards = () =>
  requestData('/api/boards/', undefined, (response) =>
    getResponseErrorMessage(response, `HTTP ${response.status}`),
  );

export const fetchBoard = (boardId) => requestData(`/api/boards/${boardId}/`);

export const createBoard = (payload) =>
  requestData('/api/boards/', jsonRequest('POST', payload), (response) =>
    getResponseErrorMessage(response, `Unable to create board (HTTP ${response.status})`),
  );

export const updateBoard = (boardId, payload, updatedAt) =>
  requestData(
    `/api/boards/${boardId}/`,
    jsonRequest('PATCH', { ...payload, expected_updated_at: updatedAt }),
    (response) =>
      getResponseErrorMessage(response, `Unable to update board (HTTP ${response.status})`),
  );

export const deleteBoard = async (boardId, revision) => {
  await requestNotoli(
    `/api/boards/${boardId}/?${new URLSearchParams({ expected_revision: revision })}`,
    deleteOptions,
    (response) =>
      getResponseErrorMessage(response, `Unable to delete board (HTTP ${response.status})`),
  );
};

export const addBoardCollaborator = (boardId, payload) =>
  requestData(`/api/boards/${boardId}/collaborators/`, jsonRequest('POST', payload), (response) =>
    getResponseErrorMessage(response, 'Unable to add collaborator.'),
  );

export const removeBoardCollaborator = (boardId, userId) =>
  requestData(`/api/boards/${boardId}/collaborators/${userId}/`, deleteOptions, (response) =>
    getResponseErrorMessage(response, 'Unable to remove collaborator.'),
  );

export const fetchLists = (boardId) => requestData(`/api/lists/?board=${boardId}`);

export const fetchList = (listId) => requestData(`/api/lists/${listId}/`);

export const createList = (boardId, payload) =>
  requestData(`/api/lists/?board=${boardId}`, jsonRequest('POST', payload));

export const updateList = (listId, payload, updatedAt) =>
  requestData(
    `/api/lists/${listId}/`,
    jsonRequest('PATCH', { ...payload, expected_updated_at: updatedAt }),
  );

export const deleteList = async (listId, revision) => {
  await requestNotoli(
    `/api/lists/${listId}/?${new URLSearchParams({ expected_revision: revision })}`,
    deleteOptions,
    (response) => getResponseErrorMessage(response, `HTTP ${response.status}`),
  );
};

export const reorderLists = (boardId, orderedIds) =>
  requestData(
    '/api/lists/reorder/',
    jsonRequest('PATCH', { board: boardId, ordered_ids: orderedIds }),
  );

export const fetchTasks = (listId) => requestData(`/api/tasks/?list=${listId}&status=all`);

const taskWriteError = (response) => getResponseErrorMessage(response, `HTTP ${response.status}`);

export const fetchTask = (taskId, boardId) => requestData(`/api/tasks/${taskId}/?board=${boardId}`);

export const fetchTaskActivity = (taskId, options) =>
  requestData(`/api/tasks/${taskId}/activity/?${new URLSearchParams(options)}`);

export const postTaskComment = (taskId, body) =>
  requestData(`/api/tasks/${taskId}/comments/`, jsonRequest('POST', { body }), taskWriteError);

export const createTask = (listId, fields) =>
  requestData('/api/tasks/', jsonRequest('POST', { ...fields, list: listId }), taskWriteError);

export const updateTask = (taskId, fields, revision) =>
  requestData(
    `/api/tasks/${taskId}/`,
    jsonRequest('PATCH', { ...fields, expected_updated_at: revision }),
    taskWriteError,
  );

export async function deleteTask(taskId, revision) {
  const query = new URLSearchParams({ expected_updated_at: revision });
  await requestNotoli(`/api/tasks/${taskId}/?${query}`, deleteOptions, taskWriteError);
}

export const reorderTasks = (listId, orderedIds) =>
  requestData(
    '/api/tasks/reorder/',
    jsonRequest('PATCH', { list: listId, ordered_ids: orderedIds }),
  );
