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
  marker,
  containerSx,
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', minHeight: 48, ...containerSx }}>
      {marker}
      <TextField
        autoFocus
        variant="standard"
        size="small"
        sx={{ flexGrow: 1, minWidth: 0, mr: 1 }}
        slotProps={{ htmlInput: { 'aria-label': placeholder } }}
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
      <IconButton aria-label="Save" onClick={onSubmit} disabled={!value.trim()}>
        <Add />
      </IconButton>
      <IconButton aria-label="Cancel" onClick={onCancel}>
        <Close />
      </IconButton>
    </Box>
  );
}
