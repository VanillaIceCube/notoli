import { createTheme } from '@mui/material/styles';

// CssBaseline makes the same palette available to component stylesheets.
const white = '#ffffff';
const themeTokens = {
  pageBackground: '#1a1a1a',
  surfaceBackground: '#f5e79e',
  surfaceText: '#555555',
  pageText: white,
};
const documentFont =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", "Oxygen", "Ubuntu", "Cantarell", "Fira Sans", "Droid Sans", "Helvetica Neue", sans-serif';

const overlayPaper = ({ theme }) => ({
  color: themeTokens.surfaceText,
  border: `2.5px solid ${themeTokens.pageBackground}`,
  borderRadius: 6,
  boxShadow: theme.shadows[3],
});

const appTheme = createTheme({
  // Controls sit on pale surfaces. A dark document does not require dark inputs.
  palette: {
    mode: 'light',
    primary: { main: themeTokens.surfaceText, contrastText: white },
    background: { default: themeTokens.pageBackground, paper: themeTokens.surfaceBackground },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        ':root': {
          '--page-background': themeTokens.pageBackground,
          '--surface-background': themeTokens.surfaceBackground,
          '--surface-text': themeTokens.surfaceText,
          '--page-text': themeTokens.pageText,
        },
        // Preserve the existing page dimensions and system document typography;
        // individual MUI controls retain their standard Roboto typography.
        html: { boxSizing: 'content-box' },
        body: {
          fontFamily: documentFont,
          lineHeight: 'normal',
          letterSpacing: 'normal',
          color: themeTokens.pageText,
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: themeTokens.pageBackground,
          color: themeTokens.surfaceBackground,
          boxShadow: 'none',
        },
      },
    },
    MuiDrawer: {
      styleOverrides: { paper: { color: themeTokens.surfaceText } },
    },
    MuiPopover: {
      styleOverrides: { paper: overlayPaper },
    },
    MuiDialogContent: {
      styleOverrides: {
        root: {
          '&.settings-content': {
            display: 'grid',
            gap: 16,
            padding: '16px var(--gutter) 20px',
            '& :where(.settings-panel)': {
              minWidth: 0,
              paddingInline: 'clamp(8px, 2.5vw, 13px)',
              border: '1px solid var(--rule)',
              borderRadius: 11,
              background: 'var(--inset)',
            },
            '& :where(.settings-row)': {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              width: '100%',
              minHeight: 48,
              padding: '8px 0',
              borderRadius: 0,
              color: 'inherit',
              font: 'inherit',
              fontSize: '0.9375rem',
              fontWeight: 500,
              lineHeight: 1.35,
              letterSpacing: 'normal',
              textTransform: 'none',
              textAlign: 'start',
              cursor: 'pointer',
              '@media (max-width: 400px)': { fontSize: '0.875rem' },
            },
            '& :where(.settings-row + .settings-row)': { borderTop: '1px solid var(--rule)' },
            '& input[role="switch"]': {
              appearance: 'none',
              flex: 'none',
              width: 39,
              height: 23,
              margin: 0,
              padding: 2,
              border: '1px solid color-mix(in srgb, var(--surface-text) 70%, var(--inset))',
              borderRadius: 20,
              background: 'color-mix(in srgb, var(--surface-text) 23%, var(--inset))',
              cursor: 'pointer',
              '&::before': {
                content: '""',
                display: 'block',
                width: 17,
                height: 17,
                borderRadius: '50%',
                background: 'var(--surface-background)',
                boxShadow: 'inset 0 0 0 1px var(--surface-text)',
                '@media (prefers-reduced-motion: no-preference)': {
                  transition: 'transform 140ms ease-out',
                },
              },
              '&:checked': {
                borderColor: 'var(--surface-text)',
                background: 'var(--surface-text)',
                '&::before': { transform: 'translateX(16px)' },
              },
              '&:focus-visible': { outline: '2px solid var(--surface-text)', outlineOffset: 2 },
              '&:disabled': { opacity: 0.45, cursor: 'default' },
              '@media (forced-colors: active)': {
                appearance: 'auto',
                '&::before': { display: 'none' },
              },
            },
          },
        },
      },
    },
    MuiMenu: {
      styleOverrides: { paper: overlayPaper },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          variants: [
            {
              props: { variant: 'boardRow' },
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                boxSizing: 'border-box',
                width: '100%',
                minHeight: 42,
                borderRadius: 4,
                backgroundColor: themeTokens.surfaceBackground,
                color: themeTokens.surfaceText,
              },
            },
          ],
        },
      },
    },
    MuiTypography: {
      styleOverrides: {
        root: ({ theme }) => ({
          variants: [
            {
              props: { variant: 'boardRowTitle' },
              style: { ...theme.typography.body1, fontSize: '1.1rem', fontWeight: 'bold' },
            },
          ],
        }),
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          variants: [
            {
              props: { variant: 'boardRowAction' },
              style: {
                display: 'flex',
                justifyContent: 'flex-start',
                padding: '6px 8px',
                backgroundColor: themeTokens.surfaceBackground,
                color: themeTokens.surfaceText,
              },
            },
          ],
        },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: ({ theme }) => ({
          variants: [
            {
              props: { dense: true },
              style: {
                ...theme.typography.body1,
                fontWeight: theme.typography.fontWeightBold,
                minHeight: 'auto',
                padding: theme.spacing(0.1, 1.5),
                '& .MuiSvgIcon-root': { fontSize: 18, marginRight: theme.spacing(1) },
              },
            },
          ],
        }),
      },
    },
    MuiDivider: {
      styleOverrides: {
        root: {
          variants: [
            {
              props: { variant: 'strong' },
              style: { borderBottomWidth: 2, backgroundColor: themeTokens.surfaceText },
            },
          ],
        },
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          variants: [
            { props: { variant: 'outlined' }, style: { backgroundColor: white } },
            {
              props: { variant: 'standard' },
              style: { color: themeTokens.surfaceText, '& .MuiInput-root': { color: 'inherit' } },
            },
          ],
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: { root: { '&.Mui-focused': { color: themeTokens.surfaceText } } },
    },
    MuiFormControl: {
      styleOverrides: {
        root: {
          '&.task-field': {
            minWidth: 0,
            '& .MuiFormLabel-root': {
              alignSelf: 'start',
              marginBottom: 5,
              color: themeTokens.surfaceText,
              fontSize: '0.85rem',
              fontWeight: 650,
            },
            '& :is(.MuiOutlinedInput-root, .MuiPickersOutlinedInput-root)': {
              minHeight: 42,
              borderRadius: 8,
              background: 'color-mix(in srgb, var(--surface-background) 70%, var(--page-text))',
              color: themeTokens.surfaceText,
              fontSize: '1rem',
              '&:not(.Mui-disabled) fieldset': {
                borderColor: 'color-mix(in srgb, var(--surface-text) 70%, transparent)',
              },
              '&:focus-within': {
                background: 'color-mix(in srgb, var(--surface-background) 50%, var(--page-text))',
                '&:not(.Mui-disabled) fieldset': { borderColor: themeTokens.surfaceText },
              },
              '& input': { minWidth: 0 },
              '@media (pointer: coarse)': { minHeight: 44 },
            },
          },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: themeTokens.surfaceText,
          },
        },
      },
    },
    MuiInput: {
      styleOverrides: { underline: { '&:after': { borderBottomColor: themeTokens.surfaceText } } },
    },
    MuiFilledInput: {
      styleOverrides: { underline: { '&:after': { borderBottomColor: themeTokens.surfaceText } } },
    },
  },
});

export default appTheme;
