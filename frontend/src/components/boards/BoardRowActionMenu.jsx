// Shared three-dot row menu for board pages; parent pages decide which row is selected.
import { Menu, MenuItem } from '@mui/material';
import Delete from '@mui/icons-material/Delete';
import Edit from '@mui/icons-material/Edit';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import Reorder from '@mui/icons-material/Reorder';
import Divider from '@mui/material/Divider';

export default function BoardRowActionMenu({
  anchorEl,
  open,
  onClose,
  onRename,
  onReorder,
  onRemove,
  onHide,
  reorderDisabled = false,
}) {
  return (
    <Menu anchorEl={anchorEl} open={open} onClose={onClose}>
      <MenuItem dense onClick={onRename}>
        <Edit />
        Rename
      </MenuItem>
      <Divider variant="strong" sx={{ my: 0, mx: 1 }} />
      <MenuItem dense onClick={onReorder} disabled={reorderDisabled}>
        <Reorder />
        Reorder
      </MenuItem>
      <Divider variant="strong" sx={{ my: 0, mx: 1 }} />
      {onHide && (
        <MenuItem dense onClick={onHide}>
          <VisibilityOff />
          Hide
        </MenuItem>
      )}
      {onHide && <Divider variant="strong" sx={{ my: 0, mx: 1 }} />}
      <MenuItem dense onClick={onRemove}>
        <Delete />
        Remove
      </MenuItem>
    </Menu>
  );
}
