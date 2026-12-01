import { applyDecorators } from '@nestjs/common';
import { ApiHeader, ApiParam, ApiResponse, ApiSecurity } from '@nestjs/swagger';
import {
  ErrorModel,
  InvalidDiagramModel,
  VersionConflictModel,
} from './api.models';

const ERRORS: Record<number, { description: string; type: unknown }> = {
  400: {
    description:
      'The request is malformed: `validation_failed` lists every invalid field in `details`.',
    type: ErrorModel,
  },
  401: {
    description:
      '`unauthenticated` (no credentials) or `invalid_api_key` (unknown or revoked key).',
    type: ErrorModel,
  },
  403: {
    description:
      '`insufficient_scope` (the API key lacks the scope in `requiredScope`), `insufficient_access` (your role on the diagram is too weak) or `session_required`.',
    type: ErrorModel,
  },
  404: {
    description:
      'No such resource — or one you have no access to. The two are deliberately indistinguishable.',
    type: ErrorModel,
  },
  409: {
    description:
      '`version_conflict`: the diagram changed since the version you started from. `currentVersion` says where it is now.',
    type: VersionConflictModel,
  },
  422: {
    description:
      '`invalid_diagram`: the Mermaid source cannot be drawn. `diagramError` says where it stops.',
    type: InvalidDiagramModel,
  },
  428: {
    description:
      '`version_required`: changing the code needs the version you are editing.',
    type: ErrorModel,
  },
  429: {
    description:
      '`rate_limited`. Wait for the number of seconds in `Retry-After`.',
    type: ErrorModel,
  },
  503: {
    description:
      '`renderer_busy` (try again in a moment) or `renderer_unavailable`.',
    type: ErrorModel,
  },
  504: {
    description: '`render_timeout`: the diagram took too long to draw.',
    type: ErrorModel,
  },
};

/**
 * The error responses of an endpoint that needs credentials. 401 and 429 are
 * common to all of them and added automatically.
 *
 * (The summary is a plain `@ApiOperation({ summary })` on the method: the
 * Swagger compiler plugin merges the method's doc comment into that
 * decorator as the description, which it can only do when it sees it.)
 */
export function ApiErrors(...errors: number[]) {
  const statuses = [...new Set([...errors, 401, 429])].sort((a, b) => a - b);
  return applyDecorators(
    ...statuses.map((status) =>
      ApiResponse({
        status,
        description: ERRORS[status].description,
        // The models are classes; the decorator's own typing wants a Type.
        type: ERRORS[status].type as never,
      }),
    ),
  );
}

/** A route that needs no credentials at all, and its error responses. */
export function ApiPublicAccess(...errors: number[]) {
  const statuses = [...new Set([...errors, 429])].sort((a, b) => a - b);
  return applyDecorators(
    ApiSecurity({}),
    ...statuses.map((status) =>
      ApiResponse({
        status,
        description: ERRORS[status].description,
        type: ERRORS[status].type as never,
      }),
    ),
  );
}

/** The `:id` of a diagram. */
export const ApiDiagramId = () =>
  ApiParam({ name: 'id', format: 'uuid', description: 'The diagram.' });

/** The optimistic-concurrency header, as an alternative to `version`. */
export const ApiIfMatch = () =>
  ApiHeader({
    name: 'If-Match',
    required: false,
    description:
      'The diagram version the change is based on, e.g. `"7"`. An alternative to `version` in the body.',
  });
