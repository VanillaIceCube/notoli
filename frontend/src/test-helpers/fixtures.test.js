import { boardFixtures, listFixtures, taskFixtures } from './fixtures';

test.each([
  ['boards', boardFixtures],
  ['lists', listFixtures],
  ['tasks', taskFixtures],
])('%s can be addressed individually by numeric route IDs', (_kind, rows) => {
  const ids = rows.map((row) => row.id);
  expect(ids.every((id) => Number.isSafeInteger(id) && id > 0)).toBe(true);
  expect(new Set(ids).size).toBe(rows.length);
});

test('board membership fixtures agree with the owner and contain each user once', () => {
  for (const board of boardFixtures) {
    expect(board.owner_details.id).toBe(board.owner);
    const members = [board.owner_details, ...board.collaborators_details];
    expect(new Set(members.map((user) => user.id)).size).toBe(members.length);
  }
});
