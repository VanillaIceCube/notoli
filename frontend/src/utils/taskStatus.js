// Keep existing checklist, API and history values compatible with the Done label.
export const taskStatuses = ['Not Started', 'In Progress', 'Blocked', 'Complete', 'Cancelled'];

export const taskEditConflict =
  'This task changed while you were editing. Close this draft and reopen it to review the latest changes.';
export const taskUpdateConflict = 'This task changed. Review it before updating.';

export function statusLabel(status) {
  return status === 'Complete' ? 'Done' : status;
}

export function isClosed(status) {
  return status === 'Complete' || status === 'Cancelled';
}
