// Count only tasks explicitly marked complete. Missing flags are not complete.
export function countCompletedTasks(tasks) {
  return tasks.filter((task) => task.completed === false).length;
}
