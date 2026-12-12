import { matchPath } from 'react-router';

export const boardRoute = { path: '/board/:boardId', caseSensitive: true };
export const listRoute = { path: '/board/:boardId/list/:listId', caseSensitive: true };
export const taskRoute = { path: '/board/:boardId/task/:taskId', caseSensitive: true };

export function taskPath(boardId, taskId, listId) {
  return `/board/${boardId}/task/${taskId}?list=${listId}`;
}

export function matchBoardPath(pathname) {
  return (
    matchPath(taskRoute, pathname) ||
    matchPath(listRoute, pathname) ||
    matchPath(boardRoute, pathname)
  );
}
