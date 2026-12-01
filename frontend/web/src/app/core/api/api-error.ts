import { HttpErrorResponse } from '@angular/common/http';
import type { ApiErrorBody } from '@freagram/shared';
import { msg } from '../i18n/i18n.service';

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ApiErrorBody).code === 'string' &&
    typeof (value as ApiErrorBody).message === 'string'
  );
}

/** The API's machine-readable error code, if the failure came from the API. */
export function apiErrorCode(error: unknown): string | null {
  return error instanceof HttpErrorResponse && isApiErrorBody(error.error)
    ? error.error.code
    : null;
}

/** A sentence that is safe and useful to show to the person. */
export function apiErrorMessage(
  error: unknown,
  fallback = msg('Something went wrong. Please try again.'),
): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return msg('Cannot reach Freagram. Check your connection and try again.');
    }
    if (error.status === 429) {
      return msg('Too many requests. Wait a moment and try again.');
    }
    if (isApiErrorBody(error.error)) {
      return error.error.details?.length
        ? error.error.details.join(' ')
        : error.error.message;
    }
  }
  return fallback;
}
