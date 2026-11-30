import type { Route } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';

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
        path: 'd/:id',
        title: 'Diagram — Freagram',
        loadComponent: () =>
          import('./features/editor/editor.page').then((m) => m.EditorPage),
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
