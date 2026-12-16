import { McpAvailabilityContext } from './McpAvailability';
import useSession from '../../hooks/authentication/useSession';
import { use, useState } from 'react';
import {
  AppBar,
  Box,
  Button,
  Toolbar,
  Typography,
  IconButton,
  Menu,
  MenuItem,
  Divider,
  ListItemText,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import AccountCircle from '@mui/icons-material/AccountCircle';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { matchBoardPath, taskReturnPath } from '../../utils/navigation';
import { logout } from '../../services/http/requestClient';
import NotificationsMenu from './NotificationsMenu';

const AUTH_PATHS = ['/login', '/register', '/forgot-password', '/reset-password'];

export default function AppHeader({ appBarHeader, setDrawerOpen, boards = [] }) {
  const connectionsEnabled = use(McpAvailabilityContext) === 'enabled';
  const location = useLocation();
  const navigate = useNavigate();

  const [profileAnchorEl, setProfileAnchorEl] = useState(null);
  const profileMenuOpen = Boolean(profileAnchorEl);
  const session = useSession();
  const { username: profileUsername, email: profileEmail } = session;
  const profilePrimary = profileUsername || profileEmail.split?.('@')?.[0] || 'username';
  const profileSecondary =
    profileEmail || (profilePrimary === 'username' ? 'username@gmail.com' : null);
  const board = matchBoardPath(location.pathname)?.params;
  const originList =
    board?.taskId && appBarHeader && new URLSearchParams(location.search).get('list');
  const parentBoard = board?.taskId && boards.find((item) => String(item.id) === board.boardId);
  if (AUTH_PATHS.includes(location.pathname)) return null;

  return (
    <Box sx={{ flexGrow: 1 }}>
      <AppBar position="static">
        <Toolbar sx={{ width: '100%', maxWidth: 'sm', mx: 'auto' }}>
          {board?.listId || board?.taskId ? (
            <Button
              color="inherit"
              startIcon={<ChevronLeft />}
              aria-label={originList ? `Back to list ${appBarHeader}` : 'Back to board'}
              sx={{ minWidth: 0, mr: 'auto', textTransform: 'none' }}
              onClick={() => navigate(taskReturnPath(board.boardId, originList), { replace: true })}
            >
              <Typography variant="h6" component="span" noWrap>
                {appBarHeader || parentBoard?.name || 'Back to board'}
              </Typography>
            </Button>
          ) : board || location.pathname === '/' ? (
            <Typography
              variant="h6"
              component="div"
              sx={{ display: 'flex', alignItems: 'center', gap: 1, mr: 'auto' }}
            >
              <img src="/notoli-mark.svg" alt="" width="26" height="26" /> notoli
            </Typography>
          ) : (
            <Typography variant="h6" component="div" noWrap sx={{ flexGrow: 1 }}>
              {appBarHeader}
            </Typography>
          )}
          <NotificationsMenu />
          <IconButton
            size="large"
            color="inherit"
            aria-label="user profile"
            onClick={(event) => setProfileAnchorEl(event.currentTarget)}
          >
            <AccountCircle />
          </IconButton>
          <Menu
            anchorEl={profileAnchorEl}
            open={profileMenuOpen}
            onClose={() => setProfileAnchorEl(null)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            slotProps={{
              paper: {
                sx: {
                  minWidth: 220,
                },
              },
            }}
          >
            <MenuItem
              disableRipple
              sx={{
                cursor: 'default',
                '&:hover': { backgroundColor: 'transparent' },
                py: 0.75,
              }}
            >
              <ListItemText
                primary={profilePrimary}
                secondary={profileSecondary}
                slotProps={{
                  primary: { sx: { fontWeight: 'bold', color: 'primary.main' } },
                  secondary: { sx: { color: 'primary.main', opacity: 1 } },
                }}
              />
            </MenuItem>
            <Divider sx={{ my: 0.25, mx: 1 }} />
            {connectionsEnabled && (
              <MenuItem
                dense
                sx={{ py: 0.5 }}
                component={RouterLink}
                to="/connections"
                onClick={() => setProfileAnchorEl(null)}
              >
                Connected Apps
              </MenuItem>
            )}
            <MenuItem
              dense
              sx={{ py: 0.5 }}
              onClick={() => {
                setProfileAnchorEl(null);
                logout();
              }}
            >
              Sign out
            </MenuItem>
          </Menu>
          <IconButton
            size="large"
            color="inherit"
            aria-label="menu"
            onClick={() => setDrawerOpen((previous) => !previous)}
          >
            <MenuIcon />
          </IconButton>
        </Toolbar>
      </AppBar>
    </Box>
  );
}
