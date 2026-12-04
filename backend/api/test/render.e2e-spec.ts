import request from 'supertest';
import { type KeyClient, createApiKey } from './support/api-key';
import { type Harness, type TestUser, createHarness } from './support/harness';
import {
  type FakeRenderer,
  RENDERER_TEST_TOKEN,
  type RealRenderer,
  TINY_PNG,
  startFakeRenderer,
  startRealRenderer,
  defaultAnswer,
} from './support/renderer';

const CODE = 'flowchart TD\n  Draft[Write draft] --> Review --> Publish\n';

describe('Validate and render (e2e, scripted renderer)', () => {
  let h: Harness;
  let renderer: FakeRenderer;
  let alice: TestUser;
  let mallory: TestUser;
  let diagramId: string;

  beforeAll(async () => {
    renderer = await startFakeRenderer();
    h = await createHarness({
      RENDERER_URL: renderer.url,
      RENDERER_TOKEN: RENDERER_TEST_TOKEN,
      RENDERER_REQUEST_TIMEOUT_MS: '1500',
    });
  });
  afterAll(async () => {
    await h.close();
    await renderer.close();
  });

  beforeEach(async () => {
    await h.testApp.resetDatabase();
    renderer.reset();
    alice = await h.user('Alice');
    mallory = await h.user('Mallory');
    diagramId = (
      await alice.post('/api/v1/diagrams', {
        title: 'Publishing: flow / v2',
        code: CODE,
        theme: 'forest',
        layout: 'dagre',
      })
    ).body.id;
  });

  const anonymous = () => request(h.testApp.app.getHttpServer());
  const renderPath = (query = '') =>
    `/api/v1/diagrams/${diagramId}/render${query}`;

  describe('POST /api/v1/validate', () => {
    it('says whether Mermaid can parse the source', async () => {
      const response = await alice
        .post('/api/v1/validate', { code: CODE })
        .expect(200);
      expect(response.body).toEqual({
        valid: true,
        kind: 'flowchart',
        diagramType: 'flowchart-v2',
      });
      expect(renderer.calls).toEqual([
        { path: '/validate', token: RENDERER_TEST_TOKEN, body: { code: CODE } },
      ]);
    });

    it('reports an error as an answer, not as a failure', async () => {
      renderer.answer = () => ({
        status: 200,
        body: {
          valid: false,
          kind: 'flowchart',
          error: {
            message: 'Unexpected token',
            detail: 'Expecting ARROW',
            line: 3,
            column: 7,
          },
        },
      });
      const response = await alice
        .post('/api/v1/validate', { code: 'flowchart TD\n  a\n  b ->\n' })
        .expect(200);
      expect(response.body).toEqual({
        valid: false,
        kind: 'flowchart',
        error: {
          message: 'Unexpected token',
          detail: 'Expecting ARROW',
          line: 3,
          column: 7,
        },
      });
    });

    it.each([
      ['no code', {}],
      ['code that is not text', { code: 42 }],
      ['code beyond 1 MB', { code: 'x'.repeat(1024 * 1024 + 1) }],
      ['an unknown field', { code: CODE, save: true }],
    ])('rejects %s before bothering the renderer', async (_label, body) => {
      await alice.post('/api/v1/validate', body).expect(400);
      expect(renderer.calls).toEqual([]);
    });
  });

  describe('POST /api/v1/render', () => {
    it('answers with the image itself', async () => {
      const response = await alice
        .post('/api/v1/render', { code: CODE })
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(response.headers['content-type']).toBe('image/svg+xml');
      expect(response.headers['content-disposition']).toBe(
        'inline; filename="diagram.svg"',
      );
      expect(response.headers['x-diagram-width']).toBe('100');
      expect(response.headers['x-diagram-height']).toBe('50');
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      // Opened directly in a browser, the SVG can run and load nothing.
      expect(response.headers['content-security-policy']).toContain('sandbox');
      expect(response.headers['content-security-policy']).toContain(
        "default-src 'none'",
      );
      expect((response.body as Buffer).toString('utf8')).toContain('<svg');
    });

    it('uses sensible defaults and passes every option on', async () => {
      await alice.post('/api/v1/render', { code: CODE }).expect(200);
      expect(renderer.calls[0]).toEqual({
        path: '/render',
        token: RENDERER_TEST_TOKEN,
        body: {
          code: CODE,
          format: 'svg',
          theme: 'default',
          layout: 'elk',
          scale: 1,
          background: 'solid',
        },
      });

      await alice
        .post('/api/v1/render', {
          code: CODE,
          format: 'png',
          theme: 'blueprint',
          layout: 'dagre',
          scale: 4,
          background: 'transparent',
        })
        .expect(200);
      expect(renderer.calls[1].body).toEqual({
        code: CODE,
        format: 'png',
        theme: 'blueprint',
        layout: 'dagre',
        scale: 4,
        background: 'transparent',
      });
    });

    it('returns PNG bytes, at 2× unless told otherwise', async () => {
      const response = await alice
        .post('/api/v1/render', { code: CODE, format: 'png' })
        .expect(200);
      expect(response.headers['content-type']).toBe('image/png');
      expect(Buffer.compare(response.body as Buffer, TINY_PNG)).toBe(0);
      expect(response.headers['x-diagram-scale']).toBe('2');
      expect(response.headers['x-diagram-width']).toBe('200');
      expect(response.headers['content-disposition']).toBe(
        'inline; filename="diagram.png"',
      );
    });

    it('answers 422 with the position of the error for a broken diagram', async () => {
      renderer.answer = () => ({
        status: 200,
        body: {
          ok: false,
          error: {
            message: 'Parse error on line 2',
            detail: 'Expecting ARROW',
            line: 2,
            column: 4,
          },
        },
      });
      const response = await alice
        .post('/api/v1/render', { code: 'flowchart TD\n  a ->\n' })
        .expect(422);
      expect(response.headers['content-type']).toContain('application/json');
      expect(response.body).toEqual({
        statusCode: 422,
        code: 'invalid_diagram',
        message: 'The diagram cannot be rendered: Parse error on line 2',
        diagramError: {
          message: 'Parse error on line 2',
          detail: 'Expecting ARROW',
          line: 2,
          column: 4,
        },
      });
    });

    it.each([
      ['an unknown format', { format: 'gif' }],
      ['an unknown theme', { theme: 'neon' }],
      ['an unknown layout', { layout: 'spiral' }],
      ['a scale below 1', { scale: 0.5 }],
      ['a scale above 4', { scale: 5 }],
      ['an unknown background', { background: '#ff0000' }],
      ['an unknown option', { width: 4000 }],
    ])('rejects %s', async (_label, option) => {
      await alice.post('/api/v1/render', { code: CODE, ...option }).expect(400);
      expect(renderer.calls).toEqual([]);
    });
  });

  describe('when the renderer cannot do its job', () => {
    it('says "busy, try again" when it is at capacity', async () => {
      renderer.answer = () => ({
        status: 503,
        body: { statusCode: 503, code: 'renderer_busy', message: 'busy' },
      });
      const response = await alice
        .post('/api/v1/render', { code: CODE })
        .expect(503);
      expect(response.body).toMatchObject({
        code: 'renderer_busy',
        retryAfterSeconds: 2,
      });
    });

    it('draws one picture at a time per person, so nobody can take every page', async () => {
      // A heavy diagram: the renderer takes a while over it.
      renderer.answer = (call) => {
        const answer = defaultAnswer(call);
        return answer === 'drop' ? answer : { ...answer, delayMs: 700 };
      };
      const first = alice.post('/api/v1/render', { code: CODE }).then((r) => r);
      // Let the first request reach the renderer.
      await new Promise((resolve) => setTimeout(resolve, 200));
      const second = await alice
        .post('/api/v1/render', { code: CODE })
        .expect(429);
      expect(second.body).toMatchObject({
        code: 'render_in_progress',
        retryAfterSeconds: 2,
      });
      // Somebody else is not held up by Alice's picture.
      await mallory.post('/api/v1/render', { code: CODE }).expect(200);
      expect((await first).status).toBe(200);
      // Once hers is done, Alice may ask again.
      await alice.post('/api/v1/render', { code: CODE }).expect(200);
    });

    it('says so when a diagram takes too long there', async () => {
      renderer.answer = () => ({
        status: 504,
        body: { statusCode: 504, code: 'render_timeout', message: 'slow' },
      });
      const response = await alice
        .post('/api/v1/render', { code: CODE })
        .expect(504);
      expect(response.body.code).toBe('render_timeout');
    });

    it('gives up waiting after its own time limit', async () => {
      renderer.answer = () => ({ status: 200, body: {}, delayMs: 4000 });
      const started = Date.now();
      const response = await alice
        .post('/api/v1/validate', { code: CODE })
        .expect(504);
      expect(response.body.code).toBe('render_timeout');
      expect(Date.now() - started).toBeLessThan(3500);
    });

    it('answers 503 when the renderer is down or drops the connection', async () => {
      renderer.answer = () => 'drop';
      const dropped = await alice
        .post('/api/v1/render', { code: CODE })
        .expect(503);
      expect(dropped.body.code).toBe('renderer_unavailable');

      renderer.answer = () => ({
        status: 503,
        body: { statusCode: 503, code: 'renderer_unavailable', message: 'x' },
      });
      const down = await alice
        .post('/api/v1/validate', { code: CODE })
        .expect(503);
      expect(down.body.code).toBe('renderer_unavailable');
    });

    it.each([
      [401, 'invalid_renderer_token'],
      [400, 'validation_failed'],
      [500, 'render_failed'],
    ])(
      'hides the details of an internal failure (%i)',
      async (status, code) => {
        renderer.answer = () => ({
          status,
          body: { statusCode: status, code, message: 'internal detail' },
        });
        const response = await alice
          .post('/api/v1/render', { code: CODE })
          .expect(502);
        expect(response.body).toEqual({
          statusCode: 502,
          code: 'render_failed',
          message: 'The diagram could not be rendered.',
        });
      },
    );
  });

  describe('GET /api/v1/shared/:token/image.svg', () => {
    async function shareLink(): Promise<{ id: string; token: string }> {
      const response = await alice
        .post(`/api/v1/diagrams/${diagramId}/share-links`, { role: 'viewer' })
        .expect(201);
      return response.body;
    }

    it('draws the diagram behind a link for anyone who has it', async () => {
      const { token } = await shareLink();
      const response = await anonymous()
        .get(`/api/v1/shared/${token}/image.svg`)
        .expect(200);
      expect(response.headers['content-type']).toBe('image/svg+xml');
      expect(response.headers['cache-control']).toBe('public, max-age=300');
      expect(response.headers['x-robots-tag']).toBe('noindex, nofollow');
      expect(response.headers['content-security-policy']).toContain('sandbox');
      expect(renderer.calls[0].body).toMatchObject({
        code: CODE,
        format: 'svg',
        theme: 'forest',
      });

      // Drawn once: the next viewer gets the same picture, or a 304.
      const again = await anonymous()
        .get(`/api/v1/shared/${token}/image.png`)
        .expect(200);
      expect(again.headers['content-type']).toBe('image/png');
      await anonymous()
        .get(`/api/v1/shared/${token}/image.svg`)
        .set('If-None-Match', response.headers['etag'])
        .expect(304);
      expect(renderer.calls).toHaveLength(2);
    });

    it('follows the latest version, and stops with the link', async () => {
      const { id, token } = await shareLink();
      const first = await anonymous()
        .get(`/api/v1/shared/${token}/image.svg`)
        .expect(200);
      const { version } = (await alice.get(`/api/v1/diagrams/${diagramId}`))
        .body;
      await alice
        .patch(`/api/v1/diagrams/${diagramId}`, {
          code: 'flowchart TD\n  A --> B\n',
          version,
        })
        .expect(200);
      const second = await anonymous()
        .get(`/api/v1/shared/${token}/image.svg`)
        .expect(200);
      expect(second.headers['etag']).not.toBe(first.headers['etag']);

      await alice
        .delete(`/api/v1/diagrams/${diagramId}/share-links/${id}`)
        .expect(204);
      await anonymous().get(`/api/v1/shared/${token}/image.svg`).expect(410);
    });

    it('knows only .svg and .png, and only real links', async () => {
      const { token } = await shareLink();
      await anonymous().get(`/api/v1/shared/${token}/image.gif`).expect(404);
      await anonymous()
        .get(`/api/v1/shared/${'x'.repeat(43)}/image.svg`)
        .expect(404);
      expect(renderer.calls).toHaveLength(0);
    });
  });

  describe('GET /api/v1/diagrams/:id/render', () => {
    it('draws the stored diagram in its own theme and layout', async () => {
      const response = await alice.get(renderPath()).expect(200);
      expect(response.headers['content-type']).toBe('image/svg+xml');
      expect(response.headers['content-disposition']).toBe(
        'inline; filename="publishing-flow-v2.svg"',
      );
      expect(renderer.calls[0].body).toEqual({
        code: CODE,
        format: 'svg',
        theme: 'forest',
        layout: 'dagre',
        scale: 1,
        background: 'solid',
      });
    });

    it('lets the query override how it is drawn', async () => {
      const response = await alice
        .get(
          renderPath(
            '?format=png&theme=blueprint&layout=elk&scale=3&background=transparent',
          ),
        )
        .expect(200);
      expect(response.headers['content-type']).toBe('image/png');
      expect(response.headers['content-disposition']).toBe(
        'inline; filename="publishing-flow-v2.png"',
      );
      expect(renderer.calls[0].body).toMatchObject({
        format: 'png',
        theme: 'blueprint',
        layout: 'elk',
        scale: 3,
        background: 'transparent',
      });
    });

    it.each(['format=gif', 'theme=neon', 'scale=9', 'scale=big', 'zoom=2'])(
      'rejects ?%s',
      async (query) => {
        await alice.get(renderPath(`?${query}`)).expect(400);
        expect(renderer.calls).toEqual([]);
      },
    );

    it('draws the same picture only once', async () => {
      const first = await alice.get(renderPath('?format=png')).expect(200);
      const second = await alice.get(renderPath('?format=png')).expect(200);
      expect(renderer.calls).toHaveLength(1);
      expect(second.headers['etag']).toBe(first.headers['etag']);
      expect(Buffer.compare(second.body as Buffer, first.body as Buffer)).toBe(
        0,
      );
      // A different picture of the same diagram is a different job.
      await alice.get(renderPath('?format=png&scale=4')).expect(200);
      await alice.get(renderPath('?format=svg')).expect(200);
      expect(renderer.calls).toHaveLength(3);
      // …but a scale means nothing for an SVG.
      await alice.get(renderPath('?format=svg&scale=4')).expect(200);
      expect(renderer.calls).toHaveLength(3);
    });

    it('draws again when the diagram has changed', async () => {
      const before = await alice.get(renderPath()).expect(200);
      await alice
        .patch(`/api/v1/diagrams/${diagramId}`, {
          code: 'flowchart TD\n  New --> Content\n',
          version: 1,
        })
        .expect(200);
      const after = await alice.get(renderPath()).expect(200);
      expect(renderer.calls).toHaveLength(2);
      expect(renderer.calls[1].body.code).toBe(
        'flowchart TD\n  New --> Content\n',
      );
      expect(after.headers['etag']).not.toBe(before.headers['etag']);
    });

    it('answers 304 to a client that already has the picture', async () => {
      const first = await alice.get(renderPath()).expect(200);
      const etag = first.headers['etag'] as string;
      expect(etag).toMatch(/^"[A-Za-z0-9_-]{32}"$/);

      const cached = await alice
        .get(renderPath())
        .set('If-None-Match', etag)
        .expect(304);
      expect(cached.text).toBe('');
      expect(cached.headers['etag']).toBe(etag);

      await alice
        .get(renderPath())
        .set('If-None-Match', '"something-else"')
        .expect(200);
    });

    it('answers 422 when the stored diagram has an error', async () => {
      renderer.answer = () => ({
        status: 200,
        body: {
          ok: false,
          error: { message: 'Broken', detail: null, line: 1, column: 0 },
        },
      });
      const response = await alice.get(renderPath()).expect(422);
      expect(response.body.code).toBe('invalid_diagram');
      // A failure is not remembered: fixing the renderer's answer is enough.
      renderer.reset();
      await alice.get(renderPath()).expect(200);
    });
  });

  describe('who may validate and render', () => {
    it('requires authentication', async () => {
      for (const attempt of [
        () => anonymous().post('/api/v1/validate').send({ code: CODE }),
        () => anonymous().post('/api/v1/render').send({ code: CODE }),
        () => anonymous().get(renderPath()),
      ]) {
        const response = await attempt();
        expect(response.status).toBe(401);
        expect(response.body.code).toBe('unauthenticated');
      }
      expect(renderer.calls).toEqual([]);
    });

    it("never draws somebody else's diagram", async () => {
      const response = await mallory.get(renderPath()).expect(404);
      expect(response.body.code).toBe('diagram_not_found');
      // Not even from the cache, once the owner has had it drawn.
      await alice.get(renderPath()).expect(200);
      await mallory.get(renderPath()).expect(404);
      await mallory.get(renderPath()).set('If-None-Match', '*').expect(404);
      expect(renderer.calls).toHaveLength(1);
    });

    it('draws for anyone the diagram is shared with, and not from the trash', async () => {
      await alice
        .post(`/api/v1/diagrams/${diagramId}/collaborators`, {
          email: mallory.email,
          role: 'viewer',
        })
        .expect(201);
      await mallory.get(renderPath()).expect(200);

      await alice.delete(`/api/v1/diagrams/${diagramId}`).expect(204);
      await mallory.get(renderPath()).expect(404);
      await alice.get(renderPath()).expect(404);
    });

    it('accepts a read-only API key', async () => {
      const reader: KeyClient = await createApiKey(h.testApp, alice, [
        'diagrams:read',
      ]);
      await reader.post('/api/v1/validate', { code: CODE }).expect(200);
      await reader.post('/api/v1/render', { code: CODE }).expect(200);
      await reader.get(renderPath()).expect(200);
    });
  });
});

describe('Render rate limit (e2e)', () => {
  let h: Harness;
  let renderer: FakeRenderer;
  const LIMIT = 3;

  beforeAll(async () => {
    renderer = await startFakeRenderer();
    h = await createHarness({
      RENDERER_URL: renderer.url,
      RATE_LIMIT_RENDER_PER_MINUTE: String(LIMIT),
    });
  });
  afterAll(async () => {
    await h.close();
    await renderer.close();
  });

  it('gives drawing its own, tighter budget', async () => {
    const alice = await h.user('Alice');
    for (let index = 0; index < LIMIT; index++) {
      await alice.post('/api/v1/validate', { code: CODE }).expect(200);
    }
    const blocked = await alice
      .post('/api/v1/render', { code: CODE })
      .expect(429);
    expect(blocked.body.code).toBe('rate_limited');
    // An agent that draws too much is told when it may draw again.
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    // Everything else carries on.
    await alice.get('/api/v1/diagrams').expect(200);
    expect(renderer.calls).toHaveLength(LIMIT);
  });
});

describe('Validate and render (e2e, real renderer and headless Chromium)', () => {
  let h: Harness;
  let renderer: RealRenderer;
  let alice: TestUser;

  beforeAll(async () => {
    renderer = await startRealRenderer();
    h = await createHarness({
      RENDERER_URL: renderer.url,
      RENDERER_TOKEN: RENDERER_TEST_TOKEN,
    });
    await h.testApp.resetDatabase();
    alice = await h.user('Alice');
  }, 60_000);
  afterAll(async () => {
    await h.close();
    await renderer.stop();
  });

  it('validates with Mermaid itself', async () => {
    const good = await alice
      .post('/api/v1/validate', { code: CODE })
      .expect(200);
    expect(good.body).toEqual({
      valid: true,
      kind: 'flowchart',
      diagramType: 'flowchart-v2',
    });

    const bad = await alice
      .post('/api/v1/validate', {
        code: '%% header\nflowchart TD\n  a --> b\n  b -> -> c\n',
      })
      .expect(200);
    expect(bad.body.valid).toBe(false);
    // The line as written, comment included.
    expect(bad.body.error.line).toBe(4);
  });

  it('renders a stored diagram as SVG and as PNG', async () => {
    const id = (
      await alice.post('/api/v1/diagrams', {
        title: 'Publishing flow',
        code: CODE,
        theme: 'blueprint',
      })
    ).body.id;

    const svg = await alice
      .get(`/api/v1/diagrams/${id}/render`)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    const markup = (svg.body as Buffer).toString('utf8');
    expect(markup.startsWith('<?xml')).toBe(true);
    for (const label of ['Write draft', 'Review', 'Publish']) {
      expect(markup).toContain(label);
    }
    expect(markup).not.toMatch(/<script/i);
    const width = Number(svg.headers['x-diagram-width']);
    const height = Number(svg.headers['x-diagram-height']);
    expect(width).toBeGreaterThan(50);

    const png = await alice
      .get(`/api/v1/diagrams/${id}/render?format=png&scale=2`)
      .expect(200);
    const bytes = png.body as Buffer;
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    // IHDR: the pixel size is twice the drawing's.
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([
      width * 2,
      height * 2,
    ]);
    expect(png.headers['x-diagram-scale']).toBe('2');
  });

  it('answers 422 with the error for source that cannot be drawn', async () => {
    const response = await alice
      .post('/api/v1/render', {
        code: 'flowchart TD\n  a --> b\n  b -> -> c\n',
      })
      .expect(422);
    expect(response.body).toMatchObject({
      code: 'invalid_diagram',
      diagramError: { line: 3 },
    });
  });
});
