import { useSnackbar } from './AppSnackbar';
import RequestStatus from './RequestStatus';
import MarkEmailReadOutlined from '@mui/icons-material/MarkEmailReadOutlined';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import NotificationsIcon from '@mui/icons-material/Notifications';
import {
  Badge,
  Box,
  Button,
  CircularProgress,
  Divider,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Popover,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { useEffect, useId, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import useNotifications from '../../hooks/notifications/useNotifications';
import { useSessionGuard } from '../../hooks/authentication/useSession';
import * as notificationApi from '../../services/notifications/notificationApiClient';
import styles from './NotificationsMenu.module.css';

function formatNotificationMessage(notification) {
  const listSuffix = notification.list_name ? ` in ${notification.list_name}.` : '';
  if (listSuffix && notification.message.endsWith(listSuffix)) {
    return `${notification.message.slice(0, -listSuffix.length)}.`;
  }
  return notification.message;
}

export default function NotificationsMenu() {
  const navigate = useNavigate();
  const isCurrentSession = useSessionGuard();
  const panelId = useId();
  const { showSnackbar } = useSnackbar();
  const [failedAction, setFailedAction] = useState(null);
  const [notificationAnchorEl, setNotificationAnchorEl] = useState(null);
  const location = useLocation();
  useEffect(() => setNotificationAnchorEl(null), [location.key]);
  const {
    notifications,
    notificationsLoading,
    notificationError,
    actionPending,
    pendingIds,
    unreadCount,
    loadNotifications,
    markRead,
    clearNotification,
    markAllRead,
    clearAll,
  } = useNotifications(notificationApi);

  async function perform(action) {
    setFailedAction(null);
    const success = await action();
    if (!success && isCurrentSession()) setFailedAction(() => action);
  }

  async function openNotification(notification) {
    const success = await markRead(notification);
    if (success && isCurrentSession() && notification.target_path) {
      setNotificationAnchorEl(null);
      navigate(notification.target_path);
    }
    return success;
  }

  async function clearInbox() {
    const success = await clearAll();
    if (success && isCurrentSession()) {
      setNotificationAnchorEl(null);
      showSnackbar('success', 'Notifications cleared.');
    }
    return success;
  }

  const bulkAction = unreadCount > 0 ? 'Mark all read' : 'Clear all';
  const bulkProgress = unreadCount > 0 ? 'Marking…' : 'Clearing…';
  const showStatus = notificationsLoading || notificationError || !notifications.length;

  return (
    <>
      <IconButton
        size="large"
        color="inherit"
        aria-label="notifications"
        aria-expanded={Boolean(notificationAnchorEl)}
        aria-controls={notificationAnchorEl ? panelId : undefined}
        onClick={(event) => setNotificationAnchorEl(event.currentTarget)}
      >
        <Badge badgeContent={unreadCount} color="error">
          <NotificationsIcon />
        </Badge>
      </IconButton>
      <Popover
        id={panelId}
        anchorEl={notificationAnchorEl}
        open={Boolean(notificationAnchorEl)}
        onClose={() => setNotificationAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: {
              width: { xs: 320, sm: 380 },
              maxWidth: 'calc(100vw - 24px)',
            },
          },
        }}
      >
        <Box className={styles.menu}>
          <Stack
            direction="row"
            sx={{
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
            }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>
              Notifications
            </Typography>
            {notifications.length > 0 && (
              <Button
                size="small"
                aria-busy={actionPending}
                startIcon={actionPending && <CircularProgress color="inherit" size={14} />}
                disabled={actionPending || pendingIds.size > 0}
                sx={{ fontWeight: 'bold' }}
                onClick={() => perform(unreadCount > 0 ? markAllRead : clearInbox)}
              >
                {actionPending ? bulkProgress : bulkAction}
              </Button>
            )}
          </Stack>
          <Divider sx={{ mt: 1, mb: showStatus ? 1.5 : 0 }} />
          {notificationsLoading && <RequestStatus>Loading notifications…</RequestStatus>}
          {!notificationsLoading && notificationError && (
            <RequestStatus
              onRetry={failedAction ? () => perform(failedAction) : loadNotifications}
              disabled={actionPending || pendingIds.size > 0}
            >
              {notificationError}
            </RequestStatus>
          )}
          {!notificationsLoading && notificationError && notifications.length > 0 && (
            <Divider sx={{ mt: 1.5 }} />
          )}
          {!notificationsLoading && !notificationError && notifications.length === 0 && (
            <Typography variant="body2" sx={{ py: 0.25 }}>
              No notifications yet.
            </Typography>
          )}
          {notifications.length > 0 && (
            <List dense disablePadding sx={{ maxHeight: 360, overflowY: 'auto' }}>
              {notifications.map((notification, index) => {
                const notificationLocation = [notification.board_name, notification.list_name]
                  .filter(Boolean)
                  .join(' · ');
                const notificationMessage = formatNotificationMessage(notification);

                return (
                  <ListItem
                    key={notification.id}
                    disablePadding
                    divider={index < notifications.length - 1}
                  >
                    <Box className={styles.item} data-unread={!notification.is_read || undefined}>
                      <ListItemButton
                        disabled={actionPending || pendingIds.has(notification.id)}
                        dense
                        onClick={() => perform(() => openNotification(notification))}
                        className={styles.row}
                      >
                        <ListItemText
                          primary={
                            <>
                              {notificationMessage}{' '}
                              {!notification.is_read && (
                                <span className={styles.unread}>Unread</span>
                              )}
                            </>
                          }
                          secondary={notificationLocation || null}
                        />
                      </ListItemButton>
                      <Tooltip
                        title={notification.is_read ? 'Delete notification' : 'Mark as read'}
                      >
                        <IconButton
                          aria-label={
                            notification.is_read
                              ? `Delete notification: ${notificationMessage}`
                              : `Mark as read: ${notificationMessage}`
                          }
                          disabled={actionPending}
                          loading={pendingIds.has(notification.id)}
                          size="small"
                          onClick={() =>
                            notification.is_read
                              ? perform(() => clearNotification(notification.id))
                              : perform(() => markRead(notification))
                          }
                          className={styles.action}
                        >
                          {notification.is_read ? (
                            <DeleteOutlined fontSize="small" />
                          ) : (
                            <MarkEmailReadOutlined fontSize="small" />
                          )}
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </ListItem>
                );
              })}
            </List>
          )}
        </Box>
      </Popover>
    </>
  );
}
