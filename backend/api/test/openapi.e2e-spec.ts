import request from 'supertest';
import { type TestApp, createTestApp } from './support/test-app';

interface Operation {
  summary?: string;
  description?: string;
  tags?: string[];
  security?: unknown[];
  parameters?: Array<{ name: string; in: string; required?: boolean }>;
  requestBody?: { content: Record<string, { schema: { $ref?: string } }> };
  responses: Record<
    string,
    { content?: Record<string, { schema: { $ref?: string; type?: string } }> }
  >;
}

interface Document {
  openapi: string;
  info: { title: string; description: string };
  paths: Record<string, Record<string, Operation>>;
  components: {
    schemas: Record<
      string,
      {
        properties?: Record<string, Record<string, unknown>>;
        required?: string[];
      }
    >;
    securitySchemes: Record<string, { type: string; scheme?: string }>;
  };
  security: unknown[];
}

describe('OpenAPI reference (e2e)', () => {
  let testApp: TestApp;
  let document: Document;

  beforeAll(async () => {
    testApp = await createTestApp();
    const response = await request(testApp.app.getHttpServer())
      .get('/api/openapi.json')
      .expect(200);
    document = response.body as Document;
  });
  afterAll(() => testApp.close());

  const operations = () =>
    Object.entries(document.paths).flatMap(([path, methods]) =>
      Object.entries(methods).map(([method, operation]) => ({
        id: `${method.toUpperCase()} ${path}`,
        operation,
      })),
    );
  const schemaOf = (ref: string | undefined) =>
    ref?.replace('#/components/schemas/', '');

  it("is public: it describes the API, not anybody's data", async () => {
    const server = testApp.app.getHttpServer();
    const page = await request(server).get('/api/docs').expect(200);
    expect(page.headers['content-type']).toContain('text/html');
    expect(page.text).toContain('Freagram API reference');
    await request(server).get('/api/openapi.yaml').expect(200);
    expect(document.openapi).toMatch(/^3\./);
    expect(document.info.title).toBe('Freagram API');
  });

  it('serves the reference page under the same strict content policy', async () => {
    const page = await request(testApp.app.getHttpServer())
      .get('/api/docs')
      .expect(200);
    const csp = page.headers['content-security-policy'] as string;
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("'unsafe-eval'");
    // The page works without inline scripts.
    expect(page.text).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>\s*\S/);
  });

  it('covers every endpoint the specification asks for', () => {
    const documented = operations().map(({ id }) => id);
    expect(documented).toEqual(
      expect.arrayContaining([
        // Diagrams
        'GET /api/v1/diagrams',
        'POST /api/v1/diagrams',
        'GET /api/v1/diagrams/{id}',
        'PATCH /api/v1/diagrams/{id}',
        'DELETE /api/v1/diagrams/{id}',
        'POST /api/v1/diagrams/{id}/move',
        'POST /api/v1/diagrams/{id}/restore',
        'POST /api/v1/diagrams/{id}/duplicate',
        // Folders
        'GET /api/v1/folders',
        'POST /api/v1/folders',
        'PATCH /api/v1/folders/{id}',
        'DELETE /api/v1/folders/{id}',
        // Versions
        'GET /api/v1/diagrams/{id}/versions',
        'GET /api/v1/diagrams/{id}/versions/{versionId}',
        'POST /api/v1/diagrams/{id}/versions/{versionId}/restore',
        // Share links
        'POST /api/v1/diagrams/{id}/share-links',
        'DELETE /api/v1/diagrams/{id}/share-links/{linkId}',
        // Validate and render
        'POST /api/v1/validate',
        'POST /api/v1/render',
        'GET /api/v1/diagrams/{id}/render',
      ]),
    );
  });

  it('leaves out what only the web app may use', () => {
    const paths = Object.keys(document.paths);
    expect(paths.filter((path) => path.startsWith('/api/auth'))).toEqual([]);
    expect(paths.filter((path) => path.includes('api-keys'))).toEqual([]);
    // Reading "who am I" is for keys too; changing the account is not.
    expect(Object.keys(document.paths['/api/v1/me'])).toEqual(['get']);
  });

  it('gives every operation a short summary and a tag', () => {
    for (const { id, operation } of operations()) {
      expect([id, typeof operation.summary]).toEqual([id, 'string']);
      expect([id, (operation.summary ?? '').length > 3]).toEqual([id, true]);
      expect([id, (operation.summary ?? '').length < 60]).toEqual([id, true]);
      expect([id, operation.tags?.length]).toEqual([id, 1]);
    }
  });

  it('asks for an API key everywhere, except where none is needed', () => {
    expect(document.components.securitySchemes['apiKey']).toMatchObject({
      type: 'http',
      scheme: 'bearer',
    });
    expect(document.security).toEqual([{ apiKey: [] }]);

    const open = operations()
      .filter(({ operation }) =>
        (operation.security ?? []).some(
          (entry) => Object.keys(entry as object).length === 0,
        ),
      )
      .map(({ id }) => id)
      .sort();
    expect(open).toEqual([
      'GET /api/health',
      'GET /api/health/live',
      'GET /api/v1/shared/{token}',
      'GET /api/v1/shared/{token}/image.{format}',
    ]);
    // Everything else says what a missing or bad key looks like.
    for (const { id, operation } of operations()) {
      if (open.includes(id)) continue;
      expect([id, Object.keys(operation.responses)]).toEqual([
        id,
        expect.arrayContaining(['401', '429']),
      ]);
    }
  });

  it('derives request schemas from what the API validates', () => {
    const update = document.paths['/api/v1/diagrams/{id}']['patch'];
    expect(
      schemaOf(update.requestBody?.content['application/json'].schema.$ref),
    ).toBe('UpdateDiagramBody');
    const body = document.components.schemas['UpdateDiagramBody'];
    expect(body.properties).toMatchObject({
      title: { type: 'string', minLength: 1, maxLength: 200 },
      layout: { type: 'string', enum: ['dagre', 'elk'] },
      version: { type: 'number', minimum: 1 },
      isFavorite: { type: 'boolean' },
    });
    // Nothing is required for a PATCH.
    expect(body.required ?? []).toEqual([]);
    expect(update.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'id', in: 'path', required: true }),
        expect.objectContaining({ name: 'If-Match', in: 'header' }),
      ]),
    );

    const link = document.components.schemas['CreateShareLinkBody'];
    expect(link.properties?.['role']).toMatchObject({
      enum: ['viewer', 'commenter', 'editor'],
    });
    expect(link.required).toEqual(['role']);

    const list = document.paths['/api/v1/diagrams']['get'];
    expect(list.parameters?.map((parameter) => parameter.name)).toEqual(
      expect.arrayContaining([
        'search',
        'folderId',
        'favorite',
        'trashed',
        'shared',
        'sort',
        'order',
        'page',
        'pageSize',
      ]),
    );
  });

  it('describes what comes back, including errors', () => {
    const get = document.paths['/api/v1/diagrams/{id}']['get'];
    expect(
      schemaOf(get.responses['200'].content?.['application/json'].schema.$ref),
    ).toBe('DiagramModel');
    expect(
      schemaOf(get.responses['404'].content?.['application/json'].schema.$ref),
    ).toBe('ErrorModel');

    const diagram = document.components.schemas['DiagramSummaryModel'];
    expect(Object.keys(diagram.properties ?? {})).toEqual(
      expect.arrayContaining([
        'id',
        'title',
        'kind',
        'theme',
        'layout',
        'version',
        'role',
        'ownerName',
        'updatedAt',
        'deletedAt',
      ]),
    );
    expect(diagram.properties?.['role']).toMatchObject({
      enum: ['owner', 'editor', 'commenter', 'viewer'],
    });

    const update = document.paths['/api/v1/diagrams/{id}']['patch'];
    expect(
      schemaOf(
        update.responses['409'].content?.['application/json'].schema.$ref,
      ),
    ).toBe('VersionConflictModel');
    expect(
      document.components.schemas['VersionConflictModel'].properties,
    ).toHaveProperty('currentVersion');

    const render = document.paths['/api/v1/diagrams/{id}/render']['get'];
    expect(Object.keys(render.responses['200'].content ?? {}).sort()).toEqual([
      'image/png',
      'image/svg+xml',
    ]);
    expect(
      schemaOf(
        render.responses['422'].content?.['application/json'].schema.$ref,
      ),
    ).toBe('InvalidDiagramModel');
  });
});
