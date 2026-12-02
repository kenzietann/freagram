import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  DocumentBuilder,
  type OpenAPIObject,
  SwaggerModule,
} from '@nestjs/swagger';

export const OPENAPI_UI_PATH = 'api/docs';
export const OPENAPI_JSON_PATH = 'api/openapi.json';

const DESCRIPTION = `
Everything the Freagram web app can do with diagrams, as a REST API.

## Authentication

Send an API key with every request:

\`\`\`
Authorization: Bearer fgXXXXXXXXXX_…
\`\`\`

Create keys under **Settings → API keys** in the web app. A key acts as the
person who created it, limited by its scopes: \`diagrams:read\` for reading,
validating and rendering, \`diagrams:write\` for everything that changes
something, and \`diagrams:share\` for inviting people and making share links
(which shows a diagram to others). (The web app itself uses session cookies plus a CSRF token; those
are not meant for other clients.)

## Changing a diagram's code safely

Every diagram has a \`version\` that increases each time its Mermaid code
changes. To change the code, say which version you started from — in the body
(\`"version": 7\`) or in an \`If-Match: "7"\` header. If someone else changed the
diagram in the meantime you get **409 \`version_conflict\`** with the
\`currentVersion\`: fetch it again, re-apply your change and retry. Nothing is
ever overwritten silently.

## Errors

Every error has the same shape: \`{ "statusCode", "code", "message" }\`.
Branch on \`code\` (stable, machine-readable); show \`message\` to people.
A diagram you have no access to answers **404 \`diagram_not_found\`**, exactly
like one that does not exist.

## Limits

There are no plan limits. The only limits are anti-abuse ones: 1 MB of
Mermaid code per diagram, and rate limits (429 with \`Retry-After\`).
`.trim();

/** Builds the OpenAPI description of the public API. */
export function buildOpenApiDocument(
  app: NestExpressApplication,
): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Freagram API')
    .setDescription(DESCRIPTION)
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'API key',
        description: 'An API key from Settings → API keys.',
      },
      'apiKey',
    )
    .addSecurityRequirements('apiKey')
    .addTag('Diagrams', 'Create, read, change, organise and delete diagrams.')
    .addTag('Versions', "A diagram's history: list, read and restore.")
    .addTag('Folders', 'Nestable folders for your own diagrams.')
    .addTag('Sharing', 'Collaborators, invitations and share links.')
    .addTag(
      'Validate and render',
      'Check Mermaid code and turn it into images.',
    )
    .addTag('Account', 'Who the caller is.')
    .addTag('Service', 'Health checks. No credentials needed.')
    .build();

  return SwaggerModule.createDocument(app, config, {
    operationIdFactory: (_controller, method) => method,
  });
}

/**
 * Serves the interactive reference at `/api/docs` and the document itself at
 * `/api/openapi.json`. Both are public: they describe the API, not its data.
 */
export function setupOpenApi(app: NestExpressApplication): OpenAPIObject {
  const document = buildOpenApiDocument(app);
  SwaggerModule.setup(OPENAPI_UI_PATH, app, document, {
    useGlobalPrefix: false,
    jsonDocumentUrl: OPENAPI_JSON_PATH,
    yamlDocumentUrl: 'api/openapi.yaml',
    customSiteTitle: 'Freagram API reference',
    swaggerOptions: {
      // Keys typed into the page are for trying things out, not for keeping.
      persistAuthorization: false,
      displayRequestDuration: true,
      docExpansion: 'list',
      tagsSorter: 'alpha',
    },
  });
  return document;
}
