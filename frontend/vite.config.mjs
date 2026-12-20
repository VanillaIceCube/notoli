import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';

// These tests run without a DOM. The two projects must partition the suite.
const nodeTests = [
  'src/services/authentication/authRedirect.test.js',
  'src/services/navigation/navigationService.test.js',
  'src/services/boards/notoliApiClient.test.js',
  'src/services/authentication/authApiClient.test.js',
  'src/services/notifications/notificationApiClient.test.js',
  'src/utils/navigation.test.js',
];

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  optimizeDeps:
    mode === 'phone'
      ? {
          include: [
            '@dnd-kit/core',
            '@dnd-kit/sortable',
            '@dnd-kit/utilities',
            '@testing-library/react',
            '@testing-library/user-event',
            '@mui/icons-material/ArrowBack',
            '@mui/icons-material/ArrowBackRounded',
            '@mui/icons-material/ChatBubbleOutlineOutlined',
            '@mui/icons-material/CheckBoxOutlineBlank',
            '@mui/icons-material/CheckRounded',
            '@mui/icons-material/DragIndicator',
            '@mui/icons-material/EditOutlined',
            '@mui/icons-material/LinkOffOutlined',
            '@mui/icons-material/Refresh',
            '@mui/icons-material/Reorder',
          ],
        }
      : undefined,
  test: {
    globals: true,
    browser: {
      enabled: mode === 'phone',
      headless: true,
      instances: [{ browser: 'chromium' }],
      provider: playwright({ contextOptions: { hasTouch: true, isMobile: true } }),
      viewport: { width: 390, height: 844 },
      commands: {
        async pullFrom(
          { page, iframe },
          target,
          { across = 0.5, drift = 0, distance = 96, mouse = false } = {},
        ) {
          const box = await iframe.locator(target.selector).boundingBox();
          const x = box.x + box.width * across;
          const y = box.y + box.height / 2;
          // Let Chromium hit-test the actual row, including one-pixel dividers.
          const client = await page.context().newCDPSession(page);
          try {
            if (mouse) {
              // DevTools device mode translates mouse drags to touch with a smaller movement threshold.
              await client.send('Emulation.setEmitTouchEventsForMouse', {
                enabled: true,
                configuration: 'mobile',
              });
              const drag = async (type, dy) => {
                await client.send('Input.emulateTouchFromMouseEvent', {
                  type,
                  x: Math.round(x),
                  y: Math.floor(y + dy),
                  button: 'left',
                  clickCount: 1,
                });
                // Model a slow drag so Chrome delivers the initial 9px move separately.
                await page.waitForTimeout(60);
              };
              await drag('mousePressed', 0);
              await drag('mouseMoved', 9);
              await drag('mouseMoved', distance);
              await drag('mouseReleased', distance);
              return;
            }
            for (let dy = 0; dy <= distance; dy += drift ? 4 : 16) {
              await client.send('Input.dispatchTouchEvent', {
                type: dy ? 'touchMove' : 'touchStart',
                touchPoints: [{ x: x + Math.min(drift, dy), y: y + dy }],
              });
            }
            await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          } finally {
            if (mouse)
              await client.send('Emulation.setEmitTouchEventsForMouse', { enabled: false });
            await client.detach();
          }
        },
        async tapBackdrop({ iframe }, target) {
          await iframe.locator(target.selector).tap({ position: { x: 2, y: 2 } });
        },
      },
    },
    environment: 'jsdom',
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          pool: 'forks',
          include: nodeTests,
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          css: { include: [/\.module\.css$/] },
          pool: 'vmForks',
          vmMemoryLimit: '384MB',
          include: ['src/**/*.test.{js,jsx}'],
          exclude: nodeTests,
          deps: {
            optimizer: {
              client: {
                enabled: true,
                include: [
                  '@mui/material',
                  '@mui/material/styles',
                  '@emotion/react',
                  '@emotion/styled',
                ],
              },
            },
          },
        },
      },
    ],
    ...(mode === 'phone' && {
      projects: undefined,
      include: [
        'src/components/app/BoardNavigationDrawer.test.jsx',
        'src/components/boards/BoardPageShell.test.jsx',
        'src/pages/boards/ListTasksPage.test.jsx',
        'src/components/app-core/Calendar.test.jsx',
        'src/components/app-core/FeedbackEntry.test.jsx',
        'src/pages/connections/Connections.test.jsx',
      ],
    }),
    // Browser Mode registers DOM matchers itself. Only jsdom needs jest-dom.
    ...(mode !== 'phone' && { setupFiles: ['@testing-library/jest-dom/vitest'] }),
    clearMocks: true,
    testTimeout: 15000,
    unstubEnvs: true,
    unstubGlobals: true,
  },
  server: {
    host: process.env.HOST || 'localhost',
    port: 3000,
    strictPort: mode !== 'phone',
    allowedHosts: ['notoli.localhost'],
    watch: { usePolling: process.env.CHOKIDAR_USEPOLLING === 'true' },
  },
  build: {
    outDir: 'dist',
    target: ['chrome117', 'edge121', 'firefox121', 'safari17'],
  },
}));
