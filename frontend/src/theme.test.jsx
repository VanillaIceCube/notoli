import { Divider, MenuItem, MenuList, TextField } from '@mui/material';
import Edit from '@mui/icons-material/Edit';
import { screen } from '@testing-library/react';
import { renderWithProviders } from './test-helpers/utils';
import theme from './theme';

test('compact action menus keep the standard text size and shorten the rows', () => {
  renderWithProviders(
    <MenuList>
      <MenuItem dense>
        <Edit titleAccess="Edit" /> Rename
      </MenuItem>
      <MenuItem>Unassigned</MenuItem>
    </MenuList>,
  );
  const compact = getComputedStyle(screen.getByRole('menuitem', { name: /Rename/ }));
  const regular = getComputedStyle(screen.getByRole('menuitem', { name: 'Unassigned' }));
  expect(compact.fontSize).toBe(regular.fontSize);
  expect(compact.fontWeight).toBe(String(theme.typography.fontWeightBold));
  expect(parseFloat(compact.paddingTop)).toBeLessThan(parseFloat(regular.paddingTop));
  expect(screen.getByRole('img', { name: 'Edit' })).toHaveStyle({ marginRight: theme.spacing(1) });
});

test('strong dividers and standard inline fields use the shared surface ink', () => {
  renderWithProviders(
    <>
      <Divider variant="strong" aria-label="Board rows" />
      <Divider aria-label="Notifications" />
      <TextField label="List name" variant="standard" />
    </>,
  );
  const boardDivider = screen.getByRole('separator', { name: 'Board rows' });
  expect(boardDivider).toHaveStyle({
    borderBottomWidth: '2px',
    backgroundColor: theme.palette.primary.main,
  });
  expect(screen.getByRole('separator', { name: 'Notifications' })).toHaveStyle({
    borderBottomWidth: '1px',
  });
  expect(screen.getByRole('textbox', { name: 'List name' })).toHaveStyle({
    color: theme.palette.primary.main,
  });
});
