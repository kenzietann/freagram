import type { Route } from '@angular/router';
import { authGuard, guestGuard, signedOutMatch } from './core/auth/auth.guards';

const loadDashboard = () =>
  import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage);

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
        path: '',
        pathMatch: 'full',
        title: 'Diagrams — Freagram',
        data: { viewKind: 'all' },
        loadComponent: loadDashboard,
      },
      {
        path: 'favorites',
        title: 'Favourites — Freagram',
        data: { viewKind: 'favorites' },
        loadComponent: loadDashboard,
      },
      {
        path: 'shared',
        title: 'Shared with me — Freagram',
        data: { viewKind: 'shared' },
        loadComponent: loadDashboard,
      },
      {
        path: 'trash',
        title: 'Trash — Freagram',
        data: { viewKind: 'trash' },
        loadComponent: loadDashboard,
      },
      {
        path: 'folder/:folderId',
        title: 'Folder — Freagram',
        data: { viewKind: 'folder' },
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
