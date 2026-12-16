import SettingsIcon from '@mui/icons-material/SettingsOutlined';
import { Box, Divider, ListItemButton, ListItemIcon, ListItemText } from '@mui/material';
import FeedbackEntry from './FeedbackEntry';

export default function NavigationDrawerFooter({ onOpenSettings, lastIssue, onPosted }) {
  return (
    <Box
      sx={{
        flexShrink: 0,
        pb: 'env(safe-area-inset-bottom)',
        color: 'var(--surface-text)',
        '& > .MuiListItemButton-root': { width: '100%', minHeight: 52, px: 2 },
        '& .MuiListItemIcon-root': { minWidth: 38, color: 'inherit' },
      }}
    >
      <Divider />
      <FeedbackEntry lastIssue={lastIssue} onPosted={onPosted} />
      <ListItemButton
        component="button"
        type="button"
        aria-haspopup="dialog"
        onClick={onOpenSettings}
      >
        <ListItemIcon>
          <SettingsIcon fontSize="small" />
        </ListItemIcon>
        <ListItemText primary="Settings" />
      </ListItemButton>
    </Box>
  );
}
