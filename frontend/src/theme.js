import { createTheme } from '@mui/material/styles';

// CssBaseline makes the same palette available to component stylesheets.
const white = '#ffffff';
const themeTokens = {
  pageBackground: '#1a1a1a',
  surfaceBackground: '#f5e79e',
  surfaceText: '#36342c',
  pageText: white,
};
const documentFont = '"Segoe UI", system-ui, sans-serif';

const notebookPaper = {
  '--margin-x': 'clamp(12px, 4vw, 22px)',
  backgroundImage:
    'linear-gradient(to right, transparent var(--margin-x), var(--margin-rule) var(--margin-x) calc(var(--margin-x) + 1px), transparent 0)',
  color: themeTokens.surfaceText,
  borderRadius: '6px 12px 12px 6px',
  boxShadow: '0 5px 14px rgb(0 0 0 / 20%)',
};

const overlayPaper = ({ theme }) => ({
  color: themeTokens.surfaceText,
  border: '1px solid var(--dialog-rule)',
  borderRadius: 10,
  boxShadow: theme.shadows[3],
});

const appTheme = createTheme({
  // Controls sit on pale surfaces. A dark document does not require dark inputs.
  palette: {
    mode: 'light',
    primary: { main: themeTokens.surfaceText, contrastText: themeTokens.surfaceBackground },
    text: { primary: themeTokens.surfaceText, secondary: '#625d46' },
    divider: 'rgb(54 52 44 / 22%)',
    background: { default: themeTokens.pageBackground, paper: themeTokens.surfaceBackground },
  },
  typography: {
    fontFamily: documentFont,
    button: { textTransform: 'none', fontWeight: 600, letterSpacing: 'normal' },
    h6: { fontWeight: 650, letterSpacing: '-0.02em' },
    subtitle2: { fontWeight: 650 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: (theme) => ({
        ':root': {
          '--page-background': themeTokens.pageBackground,
          '--surface-background': themeTokens.surfaceBackground,
          '--surface-text': themeTokens.surfaceText,
          '--page-text': themeTokens.pageText,
          '--notebook-error': '#792d21',
          '--notebook-inset': 'color-mix(in srgb, var(--surface-background) 80%, var(--page-text))',
          '--dialog-rule': theme.palette.divider,
          '--margin-rule': 'rgb(180 92 67 / 42%)',
          '--dialog-field-fill':
            'color-mix(in srgb, var(--surface-background) 70%, var(--page-text))',
          '--dialog-field-focus-fill':
            'color-mix(in srgb, var(--surface-background) 50%, var(--page-text))',
          '--dialog-field-outline': 'color-mix(in srgb, var(--surface-text) 70%, transparent)',
          '--dialog-error': theme.palette.error.dark,
        },
        'button:focus-visible, a:focus-visible, .MuiButtonBase-root.Mui-focusVisible': {
          outline: '2px solid currentColor',
          outlineOffset: '-2px',
        },
        html: { boxSizing: 'content-box' },
        body: {
          fontFamily: documentFont,
          lineHeight: 'normal',
          letterSpacing: 'normal',
          color: themeTokens.pageText,
        },
      }),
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
    MuiDialog: {
      styleOverrides: {
        paper: {
          '&.notebook-dialog': {
            ...notebookPaper,
            '--rule': 'var(--dialog-rule)',
            '--gutter': 'clamp(14px, 4vw, 22px)',
            boxSizing: 'border-box',
            width: 'min(500px, calc(100% - 24px))',
            maxWidth: 'none',
            maxHeight: 'calc(100dvh - 24px)',
            margin: 12,
            '& > header': {
              display: 'flex',
              flexShrink: 0,
              alignItems: 'center',
              minHeight: 62,
              gap: 10,
              marginInline: 'var(--gutter)',
              borderBottom: '1px solid var(--rule)',
              '& .dialog-icon': {
                display: 'grid',
                placeItems: 'center',
                width: 34,
                height: 34,
                flexShrink: 0,
                border: '1px solid var(--rule)',
                borderRadius: 10,
                background: 'var(--notebook-inset)',
              },
              '& .MuiDialogTitle-root': { flex: 1, padding: 0, fontWeight: 700 },
              '& .MuiIconButton-root': { width: 44, height: 44, color: 'inherit' },
            },
            paddingLeft: 'var(--margin-x)',
            border: '1px solid var(--page-background)',
          },
        },
      },
    },
    MuiDialogContent: {
      styleOverrides: {
        root: {
          '& .settings-content': {
            display: 'grid',
            gap: 10,
            '& :where(.settings-panel)': {
              minWidth: 0,
              paddingInline: 'clamp(8px, 2.5vw, 13px)',
              border: '1px solid var(--rule)',
              borderRadius: 11,
              background: 'var(--notebook-inset)',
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
              border:
                '1px solid color-mix(in srgb, var(--surface-text) 70%, var(--notebook-inset))',
              borderRadius: 20,
              background: 'color-mix(in srgb, var(--surface-text) 23%, var(--notebook-inset))',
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
              props: { variant: 'notebook' },
              style: {
                ...notebookPaper,
                '--row-indent': '50px',
                '& .MuiStack-root[role="status"]': {
                  display: 'grid',
                  gridTemplateColumns: 'calc(var(--row-indent) - 12px) 1fr',
                  '& .MuiCircularProgress-root': { justifySelf: 'center' },
                },
                '& .MuiAlert-root': {
                  alignItems: 'center',
                  backgroundColor: 'transparent',
                  border: 0,
                  paddingInline: 0,
                  color: 'inherit',
                  '&.MuiAlert-colorError': { color: 'var(--notebook-error)' },
                  '& .MuiAlert-icon': {
                    width: 'calc(var(--row-indent) - 12px)',
                    flexShrink: 0,
                    justifyContent: 'center',
                    color: 'inherit',
                  },
                  '& .MuiAlert-action': { paddingTop: 0, marginRight: 0 },
                  '& .MuiAlert-message': { overflowWrap: 'anywhere', minWidth: 0 },
                },
              },
            },
            {
              props: { variant: 'boardRow' },
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                boxSizing: 'border-box',
                width: '100%',
                minHeight: 48,
                borderRadius: 0,
                backgroundColor: 'transparent',
                '& .MuiIconButton-root': { width: 44, height: 44 },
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
              props: { variant: 'wordmark' },
              style: {
                ...theme.typography.h6,
                display: 'flex',
                alignItems: 'center',
                gap: theme.spacing(1),
                lineHeight: 1,
                '& span': { textBox: 'trim-both cap alphabetic' },
              },
            },
            {
              props: { variant: 'boardRowTitle' },
              style: {
                ...theme.typography.body1,
                fontWeight: 600,
                minWidth: 0,
                overflowWrap: 'anywhere',
              },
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
              props: { variant: 'contained' },
              style: { borderRadius: 8, boxShadow: 'none' },
            },
            {
              props: { variant: 'boardRowAction' },
              style: {
                display: 'flex',
                justifyContent: 'flex-start',
                padding: '6px 0',
                minHeight: 48,
                width: '100%',
                fontSize: '1rem',
                color: '#625d46',
                '& .MuiButton-startIcon': {
                  width: 38,
                  justifyContent: 'center',
                  margin: '0 12px 0 0',
                },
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
    MuiInputBase: {
      styleOverrides: {
        input: { '&::placeholder': { color: '#625d46', opacity: 1 } },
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
