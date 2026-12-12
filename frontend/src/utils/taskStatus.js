// Keep existing checklist, API and history values compatible with the Done label.
export const taskStatuses = ['Not Started', 'In Progress', 'Blocked', 'Complete', 'Cancelled'];

export function statusLabel(status) {
  return status === 'Complete' ? 'Done' : status;
}

export function isClosed(status) {
  return status === 'Complete' || status === 'Cancelled';
}
