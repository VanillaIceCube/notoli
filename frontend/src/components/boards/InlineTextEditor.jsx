// Shared inline editor for editable rows; parent pages own the value and save/cancel behavior.
import { Box, Button, IconButton, TextField } from '@mui/material';
import Add from '@mui/icons-material/Add';
import Check from '@mui/icons-material/Check';
import Close from '@mui/icons-material/Close';

export default function InlineTextEditor({
  value,
  onChange,
  onSubmit,
  onCancel,
  onDetails,
  placeholder,
  marker,
  containerSx,
  editLabel,
  busy = false,
  conflictId,
}) {
  const cancel = (
    <IconButton aria-label="Cancel" disabled={busy} onClick={onCancel}>
      <Close />
    </IconButton>
  );
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', minHeight: 48, ...containerSx }}>
      {marker}
      <TextField
        autoFocus
        variant="standard"
        size="small"
        multiline={Boolean(editLabel)}
        sx={{
          flexGrow: 1,
          minWidth: 0,
          mr: 1,
          ...(editLabel && {
            '& .MuiInput-root': {
              bgcolor: 'var(--dialog-field-fill)',
              px: 1,
              py: 0.5,
              minHeight: 40,
              borderRadius: '6px 6px 0 0',
            },
          }),
        }}
        slotProps={{
          input: { readOnly: busy || Boolean(conflictId) },
          htmlInput: {
            'aria-label': editLabel ?? placeholder,
            'aria-describedby': conflictId,
            'aria-invalid': conflictId ? true : undefined,
          },
        }}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (busy || event.nativeEvent.isComposing) return;
          if (event.key === 'Enter') {
            event.preventDefault();
            if (!conflictId) onSubmit();
          }
          if (event.key === 'Escape') onCancel();
        }}
      />
      {onDetails && (
        <Button size="small" onClick={onDetails}>
          Details
        </Button>
      )}
      {editLabel && cancel}
      <IconButton
        aria-label="Save"
        onClick={onSubmit}
        disabled={busy || Boolean(conflictId) || !value.trim()}
      >
        {editLabel ? <Check /> : <Add />}
      </IconButton>
      {!editLabel && cancel}
    </Box>
  );
}
