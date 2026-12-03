import {
  type ResolveFn,
  type Route,
  type UrlMatchResult,
  type UrlMatcher,
  UrlSegment,
} from '@angular/router';
import { authGuard, guestGuard, signedOutMatch } from './core/auth/auth.guards';
import { msg } from './core/i18n/i18n.service';

const loadDashboard = () =>
  import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage);

const DASHBOARD_TITLES: Record<string, string> = {
  all: msg('Diagrams — Freagram'),
  favorites: msg('Favourites — Freagram'),
  shared: msg('Shared with me — Freagram'),
  trash: msg('Trash — Freagram'),
  folder: msg('Folder — Freagram'),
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
    title: msg('Sign in — Freagram'),
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/login/login.page').then((m) => m.LoginPage),
  },
  {
    // Mailed links work signed in or not.
    path: 'forgot-password',
    title: msg('Forgot your password? — Freagram'),
    canActivate: [guestGuard],
    data: { mode: 'forgot' },
    loadComponent: () =>
      import('./features/login/account-link.page').then(
        (m) => m.AccountLinkPage,
      ),
  },
  {
    path: 'reset-password',
    title: msg('Choose a new password — Freagram'),
    data: { mode: 'reset' },
    loadComponent: () =>
      import('./features/login/account-link.page').then(
        (m) => m.AccountLinkPage,
      ),
  },
  {
    path: 'confirm-signup',
    title: msg('Creating your account — Freagram'),
    data: { mode: 'confirm' },
    loadComponent: () =>
      import('./features/login/account-link.page').then(
        (m) => m.AccountLinkPage,
      ),
  },
  {
    path: 'verify-email',
    title: msg('Confirm your email address — Freagram'),
    data: { mode: 'verify' },
    loadComponent: () =>
      import('./features/login/account-link.page').then(
        (m) => m.AccountLinkPage,
      ),
  },
  {
    path: 'signup',
    title: msg('Create an account — Freagram'),
    canActivate: [guestGuard],
    data: { mode: 'signup' },
    loadComponent: () =>
      import('./features/login/login.page').then((m) => m.LoginPage),
  },
  {
    // Open to everyone: the sign-up page's box links here.
    path: 'privacy',
    title: msg('Privacy policy — Freagram'),
    loadComponent: () =>
      import('./features/privacy/privacy.page').then((m) => m.PrivacyPage),
  },
  {
    // An AI app asks to connect (OAuth): yes or no, signed in.
    path: 'oauth/authorize',
    title: msg('Connect an app — Freagram'),
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/oauth/consent.page').then((m) => m.ConsentPage),
  },
  {
    // Full-screen: the editor brings its own top bar instead of the shell's.
    path: 'd/:id',
    title: msg('Diagram — Freagram'),
    canActivate: [authGuard],
    loadChildren: () =>
      import('./features/editor/editor.routes').then((m) => m.editorRoutes),
  },
  {
    // What a share link opens. No sign-in needed: the link is the permission.
    path: 's/:token',
    title: msg('Shared diagram — Freagram'),
    loadComponent: () =>
      import('./features/shared/shared.page').then((m) => m.SharedPage),
  },
  {
    // What a visitor sees before signing in. Signed in, the same address is
    // their diagrams (the next route).
    path: '',
    pathMatch: 'full',
    title: msg(
      'Freagram — diagrams you write, draw and share with your agents',
    ),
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
        path: 'guide',
        title: msg('User guide — Freagram'),
        loadComponent: () =>
          import('./features/guide/guide.page').then((m) => m.GuidePage),
      },
      {
        path: 'connect',
        title: msg('Connect an AI agent — Freagram'),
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
            title: msg('Profile — Freagram'),
            loadComponent: () =>
              import('./features/settings/profile.section').then(
                (m) => m.ProfileSection,
              ),
          },
          {
            path: 'appearance',
            title: msg('Appearance — Freagram'),
            loadComponent: () =>
              import('./features/settings/appearance.section').then(
                (m) => m.AppearanceSection,
              ),
          },
          {
            path: 'shortcuts',
            title: msg('Keyboard shortcuts — Freagram'),
            loadComponent: () =>
              import('./features/settings/shortcuts.section').then(
                (m) => m.ShortcutsSection,
              ),
          },
          {
            path: 'password',
            title: msg('Password — Freagram'),
            loadComponent: () =>
              import('./features/settings/password.section').then(
                (m) => m.PasswordSection,
              ),
          },
          {
            path: 'accounts',
            title: msg('Connected accounts — Freagram'),
            loadComponent: () =>
              import('./features/settings/accounts.section').then(
                (m) => m.AccountsSection,
              ),
          },
          {
            path: 'api-keys',
            title: msg('API keys — Freagram'),
            loadComponent: () =>
              import('./features/settings/api-keys.section').then(
                (m) => m.ApiKeysSection,
              ),
          },
          {
            path: 'apps',
            title: msg('Connected apps — Freagram'),
            loadComponent: () =>
              import('./features/settings/connected-apps.section').then(
                (m) => m.ConnectedAppsSection,
              ),
          },
          {
            path: 'ai',
            title: msg('AI assistant — Freagram'),
            loadComponent: () =>
              import('./features/settings/ai.section').then((m) => m.AiSection),
          },
          {
            path: 'danger',
            title: msg('Delete account — Freagram'),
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
    title: msg('Page not found — Freagram'),
    loadComponent: () =>
      import('./features/not-found/not-found.page').then((m) => m.NotFoundPage),
  },
];
