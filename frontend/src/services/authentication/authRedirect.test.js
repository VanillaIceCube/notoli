// @vitest-environment node

import { connectionReturnTo, loginPath } from './authRedirect';

test('pending consent is preserved without decoding its query', () => {
  const pending =
    '/connections/authorize?state=a%26b%3D%3F&resource=https%3A%2F%2Fnotoli.example%2Fmcp';
  expect(connectionReturnTo(pending)).toBe(pending);
  expect(new URLSearchParams(loginPath(pending).split('?')[1]).get('next')).toBe(pending);
});

test('a shared note returns to its original list context after sign-in', () => {
  const note = '/board/12/task/39?list=8';
  expect(new URLSearchParams(loginPath(note).split('?')[1]).get('next')).toBe(note);
  expect(connectionReturnTo(note)).toBeNull();
});

test.each([
  'https://attacker.example/connections',
  '//attacker.example/connections',
  '/\\attacker.example/connections',
  '/login',
  '/board/1',
  '/board/1/task/2?list=3&next=/login',
  '/board/1/task/2?list=abc',
  'data:text/html,example',
  null,
])('external or unsupported return destinations fall back to ordinary login: %s', (path) => {
  expect(connectionReturnTo(path)).toBeNull();
  expect(loginPath(path)).toBe('/login');
});
