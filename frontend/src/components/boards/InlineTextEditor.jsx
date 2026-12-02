// Shared inline editor for editable rows; parent pages own the value and save/cancel behavior.
import { Box, Button, IconButton, TextField } from '@mui/material';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';

export default function InlineTextEditor({
  value,
  onChange,
  onSubmit,
  onCancel,
  onDetails,
  placeholder,
  containerSx,
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', px: 1, py: 0.5, ...containerSx }}>
      <TextField
        autoFocus
        variant="standard"
        size="small"
        sx={{ flexGrow: 1, mr: 1 }}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onSubmit();
          if (event.key === 'Escape') onCancel();
        }}
      />
      {onDetails && (
        <Button size="small" onClick={onDetails}>
          Details
        </Button>
      )}
      <IconButton size="small" onClick={onSubmit} disabled={!value.trim()}>
        <Add />
      </IconButton>
      <IconButton size="small" onClick={onCancel}>
        <Close />
      </IconButton>
    </Box>
  );
}
