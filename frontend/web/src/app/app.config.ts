import { OVERLAY_DEFAULT_CONFIG } from '@angular/cdk/overlay';
import {
  provideHttpClient,
  withFetch,
  withInterceptors,
  withXsrfConfiguration,
} from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '@freagram/shared';
import { appRoutes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthService } from './core/auth/auth.service';
import { ThemeService } from './core/theme/theme.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      appRoutes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
      // One page is laid over the other (see the ::view-transition rules in
      // styles/_base.scss). Not on the first load: there is nothing to leave.
      withViewTransitions({ skipInitialTransition: true }),
    ),
    provideHttpClient(
      withFetch(),
      // The API's double-submit CSRF token: read from the cookie, echoed in
      // a header on every state-changing same-origin request.
      withXsrfConfiguration({
        cookieName: CSRF_COOKIE_NAME,
        headerName: CSRF_HEADER_NAME,
      }),
      withInterceptors([authInterceptor]),
    ),
    // Dialogs and menus are layered with z-index, not in the browser's top
    // layer: anything in the top layer covers the whole page, including the
    // notifications (toasts) that confirm what a dialog just did.
    { provide: OVERLAY_DEFAULT_CONFIG, useValue: { usePopover: false } },
    // Know who is signed in before the first route guard runs.
    provideAppInitializer(() => {
      inject(ThemeService);
      return inject(AuthService).load();
    }),
  ],
};
