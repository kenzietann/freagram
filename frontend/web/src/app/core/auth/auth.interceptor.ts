import {
  HttpContextToken,
  HttpErrorResponse,
  type HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

const ALREADY_RETRIED = new HttpContextToken<boolean>(() => false);

function isApiRequest(url: string): boolean {
  return url.startsWith('/api/');
}

function isAuthEndpoint(url: string): boolean {
  return url.startsWith('/api/auth/');
}

/**
 * Access tokens are short-lived. When the API answers 401, renew the session
 * once with the refresh cookie and replay the request; if that fails the
 * session is over and the user is sent to the sign-in page.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);

  return next(request).pipe(
    catchError((error: unknown) => {
      const renewable =
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        isApiRequest(request.url) &&
        !isAuthEndpoint(request.url) &&
        !request.context.get(ALREADY_RETRIED);
      if (!renewable) return throwError(() => error);

      return from(auth.refreshSession()).pipe(
        switchMap((renewed) => {
          if (!renewed) {
            void auth.sessionExpired();
            return throwError(() => error);
          }
          return next(
            request.clone({
              context: request.context.set(ALREADY_RETRIED, true),
            }),
          );
        }),
      );
    }),
  );
};
