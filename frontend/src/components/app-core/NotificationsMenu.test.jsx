vi.mock('@mui/material', async () => await vi.importActual('@mui/material'));
import { Route, Routes } from 'react-router';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NotificationsMenu from './NotificationsMenu';
import { renderWithProviders } from '../../test-helpers/utils';
import {
  clearAllNotifications,
  clearNotification,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/notifications/notificationApiClient';

const { mockNavigate, mockNavigateHook } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockNavigateHook: vi.fn(),
}));

vi.mock('react-router', async () => ({
  ...(await vi.importActual('react-router')),
  useNavigate: mockNavigateHook,
}));

vi.mock('../../services/notifications/notificationApiClient', () => ({
  clearAllNotifications: vi.fn(),
  clearNotification: vi.fn(),
  fetchNotifications: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  markNotificationRead: vi.fn(),
}));

describe('NotificationsMenu', () => {
  const jsonResponse = (body, ok = true) => ({
    ok,
    json: vi.fn().mockResolvedValue(body),
  });
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mockNavigateHook.mockReturnValue(mockNavigate);
    fetchNotifications.mockResolvedValue(jsonResponse([]));
    clearAllNotifications.mockResolvedValue({
      ok: true,
    });
    clearNotification.mockResolvedValue({
      ok: true,
    });
    markNotificationRead.mockResolvedValue(
      jsonResponse({
        id: 1,
        title: 'New note in Shared Board',
        message: 'collaborator created "Plan".',
        is_read: true,
        board_name: 'Shared Board',
      }),
    );
    markAllNotificationsRead.mockResolvedValue(
      jsonResponse({
        updated: 1,
      }),
    );
  });

  test('keeps the unread label until Mark all read succeeds', async () => {
    const user = userEvent.setup();
    sessionStorage.setItem('accessToken', 'access');
    fetchNotifications.mockResolvedValue(
      jsonResponse([
        { id: 1, title: 'Welcome', message: 'Your account is ready.', is_read: false },
      ]),
    );
    let complete;
    markAllNotificationsRead.mockReturnValueOnce(
      new Promise((resolve) => {
        complete = resolve;
      }),
    );
    renderWithProviders(<NotificationsMenu />);

    await user.click(screen.getByLabelText('notifications'));
    await user.click(await screen.findByRole('button', { name: 'Mark all read' }));
    expect(screen.getByRole('button', { name: /Marking/ })).toBeDisabled();
    expect(screen.getByText('Unread')).toBeVisible();

    complete(jsonResponse({ updated: 1 }));
    expect(await screen.findByRole('button', { name: 'Clear all' })).toBeEnabled();
    expect(screen.queryByText('Unread')).not.toBeInTheDocument();
  });

  test('retries the failed action on the same item without reloading the inbox', async () => {
    const user = userEvent.setup();
    sessionStorage.setItem('accessToken', 'access');
    const items = [
      { id: 7, title: 'First', message: 'Welcome', is_read: true },
      { id: 9, title: 'Second', message: 'Ready', is_read: true },
    ];
    fetchNotifications.mockResolvedValue(jsonResponse(items));
    clearNotification
      .mockResolvedValueOnce(jsonResponse(null, false))
      .mockResolvedValueOnce(jsonResponse(null));
    renderWithProviders(<NotificationsMenu />);
    await user.click(screen.getByLabelText('notifications'));
    const remove = await screen.findAllByRole('button', { name: /^Delete notification:/ });
    await user.click(remove[1]);
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getAllByRole('button', { name: /^Delete notification:/ })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /^Delete notification:/ })).toHaveLength(1),
    );
    expect(clearNotification.mock.calls).toEqual([[9], [9]]);
    expect(fetchNotifications).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('confirms clearing notifications only after a successful retry', async () => {
    const user = userEvent.setup();
    sessionStorage.setItem('accessToken', 'access');
    fetchNotifications.mockResolvedValue(
      jsonResponse([{ id: 7, title: 'Welcome', message: 'Ready', is_read: true }]),
    );
    clearAllNotifications
      .mockResolvedValueOnce(jsonResponse(null, false))
      .mockResolvedValueOnce(jsonResponse({ deleted: 1 }));
    renderWithProviders(<NotificationsMenu />);
    await user.click(screen.getByLabelText('notifications'));
    await user.click(await screen.findByRole('button', { name: 'Clear all' }));
    expect(await screen.findByRole('alert')).not.toHaveTextContent('Notifications cleared.');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Notifications cleared.')).toBeVisible();
    expect(clearAllNotifications).toHaveBeenCalledTimes(2);
    expect(fetchNotifications).toHaveBeenCalledOnce();
  });

  test('marks one notification as read in place before offering to delete it', async () => {
    sessionStorage.setItem('accessToken', 'access');
    const user = userEvent.setup();
    const notice = {
      id: 7,
      title: 'Print proofs',
      message: 'Print proofs',
      is_read: false,
      target_path: '/proofs',
    };
    fetchNotifications.mockResolvedValue(jsonResponse([notice]));
    markNotificationRead
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce(jsonResponse({ ...notice, is_read: true }));
    renderWithProviders(<NotificationsMenu />);
    const bell = screen.getByLabelText('notifications');
    expect(bell).toHaveAttribute('aria-expanded', 'false');
    await user.click(bell);

    const mark = await screen.findByRole('button', { name: 'Mark as read: Print proofs' });
    const row = screen.getByRole('button', { name: /^Print proofs Unread/ });
    expect(row).toBeVisible();
    expect(bell).toHaveAttribute('aria-expanded', 'true');
    await user.click(mark);
    expect(await screen.findByText('Could not update that notification.')).toBeVisible();
    expect(row).toHaveAccessibleName(/^Print proofs Unread/);
    expect(screen.queryByRole('button', { name: /^Delete notification:/ })).not.toBeInTheDocument();
    await user.click(mark);
    const trash = await screen.findByRole('button', { name: 'Delete notification: Print proofs' });
    expect(row).toHaveAccessibleName(/^Print proofs/);
    expect(markNotificationRead).toHaveBeenCalledWith(7);
    expect(clearNotification).not.toHaveBeenCalled();
    await user.click(trash);
    expect(clearNotification).toHaveBeenCalledWith(7);
    expect(await screen.findByText('No notifications yet.')).toBeVisible();
  });

  test('when notifications are unread, it shows a badge and notification panel', async () => {
    sessionStorage.setItem('accessToken', 'ACCESS');
    fetchNotifications.mockResolvedValue(
      jsonResponse([
        {
          id: 1,
          title: 'New note in Shared Board',
          message: 'collaborator created "Plan" in Ideas.',
          is_read: false,
          board_name: 'Shared Board',
          list_name: 'Ideas',
        },
      ]),
    );
    renderWithProviders(<NotificationsMenu />);
    expect(await screen.findByText('1')).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('notifications'));
    expect(screen.getByText('Notifications')).toBeInTheDocument();
    expect(getComputedStyle(screen.getByText('collaborator created "Plan".')).fontWeight).toBe(
      '700',
    );
    expect(screen.getByText('Shared Board · Ideas')).toBeInTheDocument();
    expect(screen.queryByText('collaborator created "Plan" in Ideas.')).toBeNull();
    expect(screen.queryByText('New note in Shared Board')).toBeNull();
    expect(
      screen.getByRole('button', {
        name: /^Mark as read:/,
      }),
    ).toBeInTheDocument();
  });
  test('when there are no notifications, it shows the empty state', async () => {
    sessionStorage.setItem('accessToken', 'ACCESS');
    renderWithProviders(<NotificationsMenu />);
    await waitFor(() => expect(fetchNotifications).toHaveBeenCalledWith());
    await userEvent.click(screen.getByLabelText('notifications'));
    expect(screen.getByText('No notifications yet.')).toBeInTheDocument();
  });
  test('when a notification row is clicked, it marks read and navigates to the target path', async () => {
    sessionStorage.setItem('accessToken', 'ACCESS');
    fetchNotifications.mockResolvedValue(
      jsonResponse([
        {
          id: 1,
          title: 'New note in Shared Board',
          message: 'collaborator added "Plan".',
          is_read: false,
          board_name: 'Shared Board',
          list_name: 'Ideas',
          target_path: '/board/12/list/34',
        },
      ]),
    );
    markNotificationRead.mockResolvedValue(
      jsonResponse({
        id: 1,
        title: 'New note in Shared Board',
        message: 'collaborator added "Plan".',
        is_read: true,
        board_name: 'Shared Board',
        list_name: 'Ideas',
        target_path: '/board/12/list/34',
      }),
    );
    renderWithProviders(<NotificationsMenu />);
    await screen.findByText('1');
    await userEvent.click(screen.getByLabelText('notifications'));
    await userEvent.click(
      screen.getByRole('button', { name: /^collaborator added "Plan"\. Unread/ }),
    );
    expect(markNotificationRead).toHaveBeenCalledWith(1);
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/board/12/list/34'));
  });
  test('when mark all read is clicked, it updates all notifications', async () => {
    sessionStorage.setItem('accessToken', 'ACCESS');
    fetchNotifications.mockResolvedValue(
      jsonResponse([
        {
          id: 1,
          title: 'New note in Shared Board',
          message: 'collaborator created "Plan".',
          is_read: false,
          board_name: 'Shared Board',
        },
        {
          id: 2,
          title: 'New list in Shared Board',
          message: 'owner created "Ideas".',
          is_read: false,
          board_name: 'Shared Board',
        },
      ]),
    );
    renderWithProviders(<NotificationsMenu />);
    expect(await screen.findByText('2')).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('notifications'));
    await userEvent.click(
      screen.getByRole('button', {
        name: /mark all read/i,
      }),
    );
    expect(markAllNotificationsRead).toHaveBeenCalledWith();
    expect(
      await screen.findByRole('button', {
        name: /clear all/i,
      }),
    ).toBeInTheDocument();
  });
  test('when all notifications are read, Clear all removes them from the panel', async () => {
    sessionStorage.setItem('accessToken', 'ACCESS');
    fetchNotifications.mockResolvedValue(
      jsonResponse([
        {
          id: 1,
          title: 'New note in Shared Board',
          message: 'collaborator created "Plan".',
          is_read: true,
          board_name: 'Shared Board',
        },
      ]),
    );
    renderWithProviders(<NotificationsMenu />);
    await userEvent.click(screen.getByLabelText('notifications'));
    await userEvent.click(
      await screen.findByRole('button', {
        name: /clear all/i,
      }),
    );
    expect(clearAllNotifications).toHaveBeenCalledWith();
    await userEvent.click(await screen.findByRole('button', { name: 'notifications' }));
    expect(await screen.findByText('No notifications yet.')).toBeInTheDocument();
  });
  test.each(['network', 'malformed'])(
    'retries a failed load without reporting an empty inbox (%s)',
    async (failure) => {
      sessionStorage.setItem('accessToken', 'access');
      if (failure === 'network') fetchNotifications.mockRejectedValueOnce(new Error('offline'));
      else
        fetchNotifications.mockResolvedValueOnce(
          jsonResponse({
            invalid: true,
          }),
        );
      fetchNotifications.mockResolvedValueOnce(jsonResponse([]));
      renderWithProviders(<NotificationsMenu />);
      await userEvent.click(screen.getByLabelText('notifications'));
      expect(
        await screen.findByText('Notifications are unavailable right now.'),
      ).toBeInTheDocument();
      expect(screen.queryByText('No notifications yet.')).not.toBeInTheDocument();
      await userEvent.click(
        screen.getByRole('button', {
          name: 'Retry',
        }),
      );
      expect(await screen.findByText('No notifications yet.')).toBeInTheDocument();
      expect(fetchNotifications).toHaveBeenCalledTimes(2);
    },
  );
  test('keeps failed clear actions visible and allows retry', async () => {
    sessionStorage.setItem('accessToken', 'access');
    fetchNotifications.mockResolvedValue(
      jsonResponse([
        {
          id: 1,
          title: 'Parity notice',
          message: 'Parity message',
          is_read: true,
        },
      ]),
    );
    clearNotification
      .mockResolvedValueOnce({
        ok: false,
      })
      .mockResolvedValueOnce({
        ok: true,
      });
    renderWithProviders(<NotificationsMenu />);
    await userEvent.click(screen.getByLabelText('notifications'));
    await screen.findByText('Parity message');
    await userEvent.click(screen.getByRole('button', { name: /^Delete notification:/ }));
    expect(await screen.findByText('Could not clear that notification.')).toBeInTheDocument();
    expect(screen.getByText('Parity message')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Delete notification:/ }));
    await waitFor(() => expect(screen.queryByText('Parity message')).not.toBeInTheDocument());
  });
  test.each(['http', 'json', 'wrong-id'])(
    'keeps unread records and the popover after failed mark-read (%s)',
    async (failure) => {
      sessionStorage.setItem('accessToken', 'access');
      fetchNotifications.mockResolvedValue(
        jsonResponse([
          {
            id: 1,
            title: 'Parity notice',
            message: 'Parity message',
            is_read: false,
            target_path: '/must-not-navigate',
          },
        ]),
      );
      markNotificationRead.mockResolvedValue(
        failure === 'http'
          ? {
              ok: false,
            }
          : {
              ok: true,
              json: async () => {
                if (failure === 'json') throw new Error('Invalid JSON');
                return {
                  id: 99,
                  is_read: true,
                };
              },
            },
      );
      renderWithProviders(<NotificationsMenu />);
      await userEvent.click(screen.getByLabelText('notifications'));
      await userEvent.click(await screen.findByText('Parity message'));
      expect(await screen.findByText('Could not update that notification.')).toBeInTheDocument();
      expect(
        screen.getByRole('button', {
          name: 'Mark all read',
        }),
      ).toBeEnabled();
      expect(mockNavigate).not.toHaveBeenCalledWith('/must-not-navigate');
    },
  );
  test('blocks item and bulk actions through mark-read response parsing', async () => {
    sessionStorage.setItem('accessToken', 'access');
    const notification = {
      id: 1,
      title: 'Parity notice',
      message: 'Parity message',
      is_read: false,
    };
    fetchNotifications.mockResolvedValue(jsonResponse([notification]));
    let resolveJson;
    markNotificationRead.mockResolvedValue({
      ok: true,
      json: () =>
        new Promise((resolve) => {
          resolveJson = resolve;
        }),
    });
    renderWithProviders(<NotificationsMenu />);
    await userEvent.click(screen.getByLabelText('notifications'));
    await userEvent.click(await screen.findByText('Parity message'));
    expect(screen.getByRole('button', { name: /^Mark as read:/ })).toBeDisabled();
    expect(screen.getByRole('progressbar')).toBeVisible();
    expect(screen.getByText('Unread')).toBeVisible();
    expect(
      screen.getByRole('button', {
        name: 'Mark all read',
      }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /^Mark as read:/ }));
    expect(clearNotification).not.toHaveBeenCalled();
    resolveJson({
      ...notification,
      is_read: true,
    });
    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: 'Clear all',
        }),
      ).toBeEnabled(),
    );
  });
  test('blocks item actions while a bulk clear is pending and preserves records on failure', async () => {
    sessionStorage.setItem('accessToken', 'access');
    fetchNotifications.mockResolvedValue(
      jsonResponse([
        {
          id: 1,
          title: 'Parity notice',
          message: 'Parity message',
          is_read: true,
        },
      ]),
    );
    let resolveClear;
    clearAllNotifications.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveClear = resolve;
      }),
    );
    renderWithProviders(<NotificationsMenu />);
    await userEvent.click(screen.getByLabelText('notifications'));
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Clear all',
      }),
    );
    expect(screen.getByRole('button', { name: /^Delete notification:/ })).toBeDisabled();
    resolveClear({
      ok: false,
    });
    expect(await screen.findByText('Could not clear notifications.')).toBeInTheDocument();
    expect(screen.getByText('Parity message')).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: 'Clear all',
      }),
    ).toBeEnabled();
  });
});

describe('NotificationsMenu response and navigation', () => {
  const notification = {
    id: 1,
    title: 'Notification title',
    message: 'Notification message',
    is_read: false,
    target_path: '/notification-target',
  };

  beforeEach(async () => {
    const actual = await vi.importActual('react-router');
    mockNavigateHook.mockImplementation(actual.useNavigate);
    vi.clearAllMocks();
    sessionStorage.clear();
    sessionStorage.setItem('accessToken', 'access');
  });
  test.each([
    null,
    {},
    'unexpected',
    1,
    ...['title', 'message'].flatMap((field) =>
      [{ text: 'bad' }, ['bad'], 42, true].map((value) => [{ ...notification, [field]: value }]),
    ),
  ])('keeps the menu usable for malformed notification JSON: %j', async (body) => {
    fetchNotifications
      .mockResolvedValueOnce({ ok: true, json: async () => body })
      .mockResolvedValue({ ok: true, json: async () => [notification] });
    const user = userEvent.setup();
    renderWithProviders(<NotificationsMenu />);
    await user.click(screen.getByLabelText('notifications'));
    expect(await screen.findByText('Notifications are unavailable right now.')).toBeVisible();
    expect(screen.getByRole('button', { name: /Retry/i })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(await screen.findByText(notification.message)).toBeVisible();
    expect(screen.getByText('Unread')).toBeVisible();
    expect(screen.queryByText('Notifications are unavailable right now.')).not.toBeInTheDocument();
  });

  test.each([
    ['title', {}],
    ['message', []],
    ['target_path', {}],
    ['is_read', 'true'],
    ['board_name', {}],
    ['list_name', {}],
  ])(
    'keeps the cached row and prevents navigation after malformed %s in mark-read',
    async (field, value) => {
      fetchNotifications.mockResolvedValue({ ok: true, json: async () => [notification] });
      markNotificationRead
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ ...notification, is_read: true, [field]: value }),
        })
        .mockResolvedValue({ ok: true, json: async () => ({ ...notification, is_read: true }) });
      const user = userEvent.setup();
      renderWithProviders(
        <Routes>
          <Route path="/" element={<NotificationsMenu />} />
          <Route path="/notification-target" element={<h1>Notification destination</h1>} />
        </Routes>,
      );
      await user.click(screen.getByLabelText('notifications'));
      const row = await screen.findByRole('button', { name: `${notification.message} Unread` });
      await user.click(row);
      expect(await screen.findByText('Could not update that notification.')).toBeVisible();
      expect(row).toBeVisible();
      expect(
        screen.queryByRole('heading', { name: 'Notification destination' }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Mark as read:/ })).toBeEnabled();
      await user.click(row);
      expect(
        await screen.findByRole('heading', { name: 'Notification destination' }),
      ).toBeVisible();
      expect(markNotificationRead).toHaveBeenCalledTimes(2);
    },
  );
});
