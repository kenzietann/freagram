import { inject } from '@angular/core';
import { type CanActivateFn, type CanMatchFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Signed-in area. Remembers where the visitor was heading. */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  if (auth.isAuthenticated()) return true;
  return inject(Router).createUrlTree(['/login'], {
    queryParams: state.url === '/' ? {} : { returnTo: state.url },
  });
};

/** The sign-in page is pointless once signed in. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? inject(Router).createUrlTree(['/']) : true;
};

/** Routes that exist only for visitors who are not signed in (the homepage). */
export const signedOutMatch: CanMatchFn = () =>
  !inject(AuthService).isAuthenticated();
