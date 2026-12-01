import {
  type ResolveFn,
  type Route,
  type UrlMatchResult,
  type UrlMatcher,
  UrlSegment,
} from '@angular/router';
import { authGuard, guestGuard, signedOutMatch } from './core/auth/auth.guards';

const loadDashboard = () =>
  import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage);

const DASHBOARD_TITLES: Record<string, string> = {
  all: 'Diagrams — Freagram',
  favorites: 'Favourites — Freagram',
  shared: 'Shared with me — Freagram',
  trash: 'Trash — Freagram',
  folder: 'Folder — Freagram',
};

/**
 * `/`, `/favorites`, `/shared`, `/trash` and `/folder/:folderId` are views of
 * one page. They are one route, so that going from one to the other keeps the
 * page: the sidebar stays as it is, with the folders somebody has opened.
 * Which view it is reaches the page as its `viewKind` (and `folderId`) input.
 */
export const dashboardMatcher: UrlMatcher = (segments) => {
  const view = (
    kind: string,
    more: Record<string, UrlSegment> = {},
  ): UrlMatchResult => ({
    consumed: segments,
    posParams: { viewKind: new UrlSegment(kind, {}), ...more },
  });
  if (segments.length === 0) return view('all');
  const [first, second] = segments;
  if (
    segments.length === 1 &&
    ['favorites', 'shared', 'trash'].includes(first.path)
  ) {
    return view(first.path);
  }
  if (segments.length === 2 && first.path === 'folder') {
    return view('folder', { folderId: second });
  }
  return null;
};

const dashboardTitle: ResolveFn<string> = (route) =>
  DASHBOARD_TITLES[route.params['viewKind'] as string] ??
  DASHBOARD_TITLES['all'];

export const appRoutes: Route[] = [
  {
    path: 'login',
    title: 'Sign in — Freagram',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/login/login.page').then((m) => m.LoginPage),
  },
  {
    // Full-screen: the editor brings its own top bar instead of the shell's.
    path: 'd/:id',
    title: 'Diagram — Freagram',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./features/editor/editor.routes').then((m) => m.editorRoutes),
  },
  {
    // What a share link opens. No sign-in needed: the link is the permission.
    path: 's/:token',
    title: 'Shared diagram — Freagram',
    loadComponent: () =>
      import('./features/shared/shared.page').then((m) => m.SharedPage),
  },
  {
    // What a visitor sees before signing in. Signed in, the same address is
    // their diagrams (the next route).
    path: '',
    pathMatch: 'full',
    title: 'Freagram — diagrams you write, draw and share with your agents',
    canMatch: [signedOutMatch],
    loadComponent: () =>
      import('./features/home/home.page').then((m) => m.HomePage),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/app-shell').then((m) => m.AppShell),
    children: [
      {
        matcher: dashboardMatcher,
        title: dashboardTitle,
        loadComponent: loadDashboard,
      },
      {
        path: 'connect',
        title: 'Connect an AI agent — Freagram',
        loadComponent: () =>
          import('./features/connect/connect.page').then((m) => m.ConnectPage),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/settings/settings.page').then(
            (m) => m.SettingsPage,
          ),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'profile' },
          {
            path: 'profile',
            title: 'Profile — Freagram',
            loadComponent: () =>
              import('./features/settings/profile.section').then(
                (m) => m.ProfileSection,
              ),
          },
          {
            path: 'appearance',
            title: 'Appearance — Freagram',
            loadComponent: () =>
              import('./features/settings/appearance.section').then(
                (m) => m.AppearanceSection,
              ),
          },
          {
            path: 'accounts',
            title: 'Connected accounts — Freagram',
            loadComponent: () =>
              import('./features/settings/accounts.section').then(
                (m) => m.AccountsSection,
              ),
          },
          {
            path: 'api-keys',
            title: 'API keys — Freagram',
            loadComponent: () =>
              import('./features/settings/api-keys.section').then(
                (m) => m.ApiKeysSection,
              ),
          },
          {
            path: 'ai',
            title: 'AI assistant — Freagram',
            loadComponent: () =>
              import('./features/settings/ai.section').then((m) => m.AiSection),
          },
          {
            path: 'danger',
            title: 'Delete account — Freagram',
            loadComponent: () =>
              import('./features/settings/danger.section').then(
                (m) => m.DangerSection,
              ),
          },
        ],
      },
    ],
  },
  {
    path: '**',
    title: 'Page not found — Freagram',
    loadComponent: () =>
      import('./features/not-found/not-found.page').then((m) => m.NotFoundPage),
  },
];
