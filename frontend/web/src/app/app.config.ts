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
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withNavigationErrorHandler,
  withViewTransitions,
} from '@angular/router';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '@freagram/shared';
import { appRoutes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthService } from './core/auth/auth.service';
import { I18n } from './core/i18n/i18n.service';
import { TranslatedTitleStrategy } from './core/i18n/title-strategy';
import { ThemeService } from './core/theme/theme.service';
import { moveToNewVersion } from './core/update/fresh-import';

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
      // A page of the app that cannot be loaded because a new version was
      // deployed since this one was opened: go to it on the new version.
      withNavigationErrorHandler((error) => void moveToNewVersion(error.url)),
    ),
    { provide: TitleStrategy, useExisting: TranslatedTitleStrategy },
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
    // Know who is signed in before the first route guard runs, and have the
    // words of the chosen language before the first page is drawn.
    provideAppInitializer(() => {
      inject(ThemeService);
      return Promise.all([inject(AuthService).load(), inject(I18n).load()]);
    }),
  ],
};
