import useSession, { useSessionGuard } from './hooks/authentication/useSession';
import useBoardList from './hooks/boards/useBoardList';
import RouteContent from './components/app-core/RouteContent';
import { CssBaseline, ThemeProvider } from '@mui/material';
import appTheme from './theme';
import { lazy, useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter as Router, Route, Routes, useLocation, useNavigate } from 'react-router';
import AuthenticatedRoute from './components/app-core/AuthenticatedRoute';
import McpRouteGuard, { McpAvailabilityProvider } from './components/app-core/McpAvailability';
import AppHeader from './components/app-core/AppHeader';
import { SnackbarProvider, useSnackbar } from './components/app-core/AppSnackbar';
import BoardNavigationDrawer from './components/app/BoardNavigationDrawer';
import AppSettings from './components/app/AppSettings';
import NavigationBridge from './components/app-core/NavigationBridge';
import { boardRoute, listRoute, taskRoute, matchBoardPath } from './utils/navigation';
import BoardHomeRedirect from './components/app/BoardHomeRedirect';

const Login = lazy(() => import('./pages/authentication/Login'));
const Register = lazy(() => import('./pages/authentication/Register'));
const ForgotPassword = lazy(() => import('./pages/authentication/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/authentication/ResetPassword'));
const BoardListsPage = lazy(() => import('./pages/boards/BoardListsPage'));
const ListTasksPage = lazy(() => import('./pages/boards/ListTasksPage'));
const TaskPage = lazy(() => import('./pages/boards/TaskPage'));
const ConnectedApps = lazy(() => import('./pages/connections/Connections'));
const OAuthConsent = lazy(() =>
  import('./pages/connections/Connections').then((module) => ({ default: module.OAuthConsent })),
);

function usePaperResize() {
  const previousHeightRef = useRef(0);
  // Only the visible route owns this ref. Capture its height just before it leaves.
  return useCallback((paper) => {
    const from = previousHeightRef.current;
    if (from && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const to = paper.getBoundingClientRect().height;
      if (to && from !== to) {
        paper.animate(
          [
            { height: `${from}px`, overflow: 'clip' },
            { height: `${to}px`, overflow: 'clip' },
          ],
          { duration: 260, easing: 'cubic-bezier(0.2, 0, 0.2, 1)' },
        );
      }
    }
    return () => {
      previousHeightRef.current = paper.getBoundingClientRect().height;
    };
  }, []);
}

function BoardRoutes({
  setAppBarHeader,
  settingsUpdate,
  gesturesEnabled,
  onOpenDrawer,
  drawerGestureRef,
}) {
  const location = useLocation();
  const currentSignature = `${location.pathname}${location.search}${location.hash}`;
  // Keep the current page visible until the next one is ready.
  const [routeSlots, setRouteSlots] = useState([{ signature: currentSignature, location }]);
  const paperRef = usePaperResize();

  useEffect(() => {
    setRouteSlots((slots) => {
      const [activeSlot, pendingSlot] = slots;
      if (!matchBoardPath(activeSlot.location.pathname) || !matchBoardPath(location.pathname)) {
        return [{ signature: currentSignature, location }];
      }
      // Back can return to the visible page before the pending page finishes loading.
      if (activeSlot.signature === currentSignature) return pendingSlot ? [activeSlot] : slots;
      if (pendingSlot?.signature === currentSignature) return slots;
      return [activeSlot, { signature: currentSignature, location }];
    });
  }, [currentSignature, location]);

  const handlePageReady = useCallback(
    (readySignature) => {
      if (readySignature !== currentSignature) return;

      setRouteSlots((slots) => {
        const readySlot = slots.find((slot) => slot.signature === readySignature);
        if (!readySlot || slots.length === 1) return slots;
        return [readySlot];
      });
    },
    [currentSignature],
  );

  const gestures = { gesturesEnabled, onOpenDrawer, drawerGestureRef };
  return routeSlots.map(({ signature, location }, index) => {
    const page = {
      active: index === 0,
      paperRef: index === 0 ? paperRef : undefined,
      onPageReady: () => handlePageReady(signature),
      setAppBarHeader,
    };
    return (
      <div key={signature} hidden={!page.active}>
        <RouteContent routeKey={signature} onError={page.onPageReady}>
          <Routes location={location}>
            <Route
              {...boardRoute}
              element={
                <AuthenticatedRoute>
                  <BoardListsPage {...page} {...gestures} settingsRevision={settingsUpdate} />
                </AuthenticatedRoute>
              }
            />

            <Route
              {...listRoute}
              element={
                <AuthenticatedRoute>
                  <ListTasksPage {...page} {...gestures} settingsUpdate={settingsUpdate} />
                </AuthenticatedRoute>
              }
            />
            <Route
              {...taskRoute}
              element={
                <AuthenticatedRoute>
                  <TaskPage {...page} settingsUpdate={settingsUpdate} />
                </AuthenticatedRoute>
              }
            />
            <Route path="*" element={<h1>Page not found</h1>} />
          </Routes>
        </RouteContent>
      </div>
    );
  });
}

function ApplicationSession() {
  const { showSnackbar } = useSnackbar();
  const navigate = useNavigate();
  const location = useLocation();
  const isCurrentSession = useSessionGuard();
  const boardList = useBoardList();
  const [appBarHeader, setAppBarHeader] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerGestureRef = useRef(null);
  const [settingsView, setSettingsView] = useState(null);
  const [settingsUpdate, setSettingsUpdate] = useState(null);

  useEffect(() => {
    function closeOverlays() {
      setDrawerOpen(false);
      setSettingsView(null);
    }
    window.addEventListener('popstate', closeOverlays);
    return () => window.removeEventListener('popstate', closeOverlays);
  }, []);

  return (
    <>
      <NavigationBridge />
      <AppHeader
        boards={boardList.boards}
        appBarHeader={appBarHeader}
        setDrawerOpen={setDrawerOpen}
      />
      <BoardNavigationDrawer
        boardList={boardList}
        selectingBoard={location.pathname === '/'}
        onOpenVisibility={() => {
          setDrawerOpen(false);
          setSettingsView('visibility');
        }}
        open={drawerOpen}
        setDrawerOpen={setDrawerOpen}
        drawerGestureRef={drawerGestureRef}
        onOpenSettings={() => {
          setDrawerOpen(false);
          setSettingsView('settings');
        }}
      />
      <AppSettings
        open={settingsView !== null}
        visibilityOpen={settingsView === 'visibility'}
        onOpenVisibility={() => setSettingsView('visibility')}
        onClose={() => setSettingsView(settingsView === 'visibility' ? 'settings' : null)}
        onAfterClose={(preferences) => setSettingsUpdate({ preferences })}
        onVisibilityChange={(kind, item) => {
          if (!isCurrentSession()) return;
          const current = matchBoardPath(location.pathname)?.params;
          if (kind === 'board') {
            boardList.retry();
            if (!item.visible && String(item.id) === current?.boardId)
              navigate('/', { replace: true });
          } else {
            setSettingsUpdate({});
            if (!item.visible && String(item.id) === current?.listId)
              navigate(`/board/${item.board_id}`, { replace: true });
          }
        }}
      />
      <RouteContent>
        <Routes>
          <Route
            path="/"
            element={
              <AuthenticatedRoute>
                <BoardHomeRedirect boardList={boardList} setDrawerOpen={setDrawerOpen} />
              </AuthenticatedRoute>
            }
          />
          <Route path="/login" element={<Login showSnackbar={showSnackbar} />} />
          <Route path="/register" element={<Register showSnackbar={showSnackbar} />} />
          <Route path="/forgot-password" element={<ForgotPassword showSnackbar={showSnackbar} />} />
          <Route path="/reset-password" element={<ResetPassword showSnackbar={showSnackbar} />} />
          <Route
            path="/connections/authorize"
            element={
              <McpRouteGuard>
                <AuthenticatedRoute>
                  <OAuthConsent />
                </AuthenticatedRoute>
              </McpRouteGuard>
            }
          />
          <Route
            path="/connections"
            element={
              <McpRouteGuard>
                <AuthenticatedRoute>
                  <ConnectedApps />
                </AuthenticatedRoute>
              </McpRouteGuard>
            }
          />
          <Route
            path="*"
            element={
              <BoardRoutes
                setAppBarHeader={setAppBarHeader}
                settingsUpdate={settingsUpdate}
                gesturesEnabled={!drawerOpen && settingsView === null}
                onOpenDrawer={() => setDrawerOpen(true)}
                drawerGestureRef={drawerGestureRef}
              />
            }
          />
        </Routes>
      </RouteContent>
    </>
  );
}

export default function App() {
  const { version, accessToken } = useSession();
  return (
    <ThemeProvider theme={appTheme}>
      <CssBaseline />
      <SnackbarProvider>
        <Router basename={import.meta.env.BASE_URL}>
          <McpAvailabilityProvider signedIn={Boolean(accessToken)}>
            <ApplicationSession key={version} />
          </McpAvailabilityProvider>
        </Router>
      </SnackbarProvider>
    </ThemeProvider>
  );
}
