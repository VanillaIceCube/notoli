import { useState } from 'react';
import {
  Box,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Select,
  Typography,
} from '@mui/material';
import Close from '@mui/icons-material/Close';
import Check from '@mui/icons-material/Check';

const timings = ['Off', 'Right away', '5 min', '24 hr'];

export default function SettingsDialog({ open, onClose }) {
  const [timing, setTiming] = useState('Off');

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="settings-title"
      slotProps={{
        paper: {
          sx: { m: 2, width: 'calc(100% - 32px)', borderRadius: 2, color: 'var(--surface-text)' },
        },
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2.5,
          py: 1.5,
        }}
      >
        <DialogTitle id="settings-title" sx={{ p: 0, fontSize: 24, fontWeight: 'bold' }}>
          Settings
        </DialogTitle>
        <IconButton aria-label="Close settings" onClick={onClose} color="inherit">
          <Close />
        </IconButton>
      </Box>
      <Divider sx={{ mx: 2.5, borderBottomWidth: 2, borderColor: 'var(--surface-text)' }} />
      <DialogContent sx={{ px: 2.5, pt: 2, pb: 1 }}>
        <Typography
          component="h3"
          sx={{
            fontSize: 12,
            fontWeight: 700,
            lineHeight: '16px',
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
          }}
        >
          Tasks
        </Typography>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
            py: 1.25,
          }}
        >
          <Box component="span">
            <Typography
              component="span"
              id="auto-hide-label"
              sx={{ display: 'block', fontWeight: 'bold' }}
            >
              Auto-hide
            </Typography>
            <Typography component="span" id="auto-hide-description" variant="body2">
              After completion
            </Typography>
          </Box>
          <Select
            size="small"
            labelId="auto-hide-label"
            aria-describedby="auto-hide-description"
            value={timing}
            onChange={(event) => setTiming(event.target.value)}
            renderValue={(value) => value}
            sx={{
              minWidth: 112,
              minHeight: 42,
              fontSize: 14,
              color: 'inherit',
              bgcolor: 'rgba(255,255,255,0.23)',
            }}
            MenuProps={{
              slotProps: {
                paper: {
                  sx: { mt: 0.375, bgcolor: '#fff9dc', border: '1px solid #9b916c' },
                },
                list: { sx: { p: 0.5 } },
              },
            }}
          >
            {timings.map((option) => (
              <MenuItem
                key={option}
                value={option}
                sx={{
                  minHeight: 36,
                  px: 1.25,
                  gap: 1,
                  justifyContent: 'space-between',
                  fontSize: 14,
                  borderRadius: 1,
                }}
              >
                {option}
                {option === timing && <Check sx={{ fontSize: 16 }} />}
              </MenuItem>
            ))}
          </Select>
        </Box>
      </DialogContent>
    </Dialog>
  );
}
