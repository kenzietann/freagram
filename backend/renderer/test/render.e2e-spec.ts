import { type Server, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { RENDERER_TOKEN_HEADER, themeMeta } from '@freagram/shared';
import request from 'supertest';
import {
  type TestRenderer,
  hexToRgb,
  inspectPng,
  startRenderer,
} from './support';

const FLOW =
  'flowchart TD\n  start[Order placed] --> pack[Pack parcel] --> ship[Ship it]\n';

describe('Renderer (e2e, headless Chromium)', () => {
  let renderer: TestRenderer;

  beforeAll(async () => {
    renderer = await startRenderer({ RENDERER_POOL_SIZE: '2' });
  });
  afterAll(() => renderer.close());

  describe('access', () => {
    it('reports its health without a token', async () => {
      const response = await request(renderer.app.getHttpServer())
        .get('/health')
        .expect(200);
      expect(response.body).toMatchObject({
        status: 'ok',
        service: 'renderer',
        checks: { browser: 'up' },
      });
    });

    it.each([
      ['no token', undefined],
      ['a wrong token', 'x'.repeat(30)],
      ['an empty token', ''],
    ])('refuses to draw for a caller with %s', async (_label, token) => {
      for (const path of ['/render', '/validate']) {
        const call = request(renderer.app.getHttpServer()).post(path);
        if (token !== undefined) call.set(RENDERER_TOKEN_HEADER, token);
        const response = await call.send({ code: FLOW });
        expect(response.status).toBe(401);
        expect(response.body.code).toBe('invalid_renderer_token');
      }
    });
  });

  describe('SVG', () => {
    it('draws a self-contained SVG document', async () => {
      const response = await renderer.render({ code: FLOW }).expect(200);
      const result = response.body;
      expect(result).toMatchObject({ ok: true, format: 'svg', scale: 1 });
      expect(result.width).toBeGreaterThan(50);
      expect(result.height).toBeGreaterThan(50);

      const svg: string = result.data;
      expect(
        svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<svg'),
      ).toBe(true);
      expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(svg).toContain(`width="${result.width}"`);
      expect(svg).toContain(`height="${result.height}"`);
      for (const label of ['Order placed', 'Pack parcel', 'Ship it']) {
        expect(svg).toContain(label);
      }
      // The diagram font travels inside the file.
      expect(svg).toContain('@font-face');
      expect(svg).toContain('Plus Jakarta Sans Variable');
      expect(svg).toContain('data:font/woff2;base64,');
      // The default theme's surface, as in the editor.
      expect(svg).toMatch(/<rect [^>]*fill="#ffffff"/);
    });

    it('leaves the background out when asked to', async () => {
      const result = (
        await renderer
          .render({ code: FLOW, background: 'transparent' })
          .expect(200)
      ).body;
      expect(result.data).not.toMatch(/<rect [^>]*fill="#ffffff"[^>]*\/>\s*<g/);
      expect(result.data.indexOf('<rect')).toBeGreaterThan(
        result.data.indexOf('<g'),
      );
    });

    it('applies the theme and the layout engine', async () => {
      const elk = (await renderer.render({ code: FLOW })).body;
      const dagre = (await renderer.render({ code: FLOW, layout: 'dagre' }))
        .body;
      const dark = (await renderer.render({ code: FLOW, theme: 'blueprint' }))
        .body;
      expect(dagre.ok && dark.ok).toBe(true);
      // Two engines do not lay the same graph out identically…
      expect(dagre.data).not.toBe(elk.data);
      // …and a theme changes colours, not the drawing's size.
      expect(dark.data).toContain(
        `fill="${themeMeta('blueprint').background}"`,
      );
      // (Among themes of one family: the default look draws roomier boxes.)
      const classic = (await renderer.render({ code: FLOW, theme: 'classic' }))
        .body;
      expect([dark.width, dark.height]).toEqual([
        classic.width,
        classic.height,
      ]);
    });

    it.each([
      [
        'sequence',
        'sequenceDiagram\n  Alice->>Bob: Hello\n  Bob-->>Alice: Hi\n',
        'Alice',
      ],
      [
        'class',
        'classDiagram\n  class Animal {\n    +String name\n  }\n',
        'Animal',
      ],
      ['state', 'stateDiagram-v2\n  [*] --> Idle\n  Idle --> Busy\n', 'Idle'],
      ['er', 'erDiagram\n  CUSTOMER ||--o{ ORDER : places\n', 'CUSTOMER'],
      [
        'gantt',
        'gantt\n  title Plan\n  section A\n  Task one :a1, 2026-01-01, 3d\n',
        'Task one',
      ],
      ['pie', 'pie title Pets\n  "Dogs" : 4\n  "Cats" : 3\n', 'Dogs'],
      [
        'mindmap',
        'mindmap\n  root((Freagram))\n    Editor\n    Agents\n',
        'Editor',
      ],
    ])('draws a %s diagram', async (_kind, code, label) => {
      const result = (await renderer.render({ code }).expect(200)).body;
      expect(result.ok).toBe(true);
      expect(result.data).toContain(label);
    });
  });

  describe('PNG', () => {
    it('draws a PNG at the requested scale', async () => {
      const one = (await renderer.render({ code: FLOW, format: 'png' })).body;
      const two = (
        await renderer.render({ code: FLOW, format: 'png', scale: 2 })
      ).body;
      expect(one).toMatchObject({ ok: true, format: 'png', scale: 1 });
      expect(two).toMatchObject({ ok: true, format: 'png', scale: 2 });

      const small = inspectPng(Buffer.from(one.data, 'base64'));
      const large = inspectPng(Buffer.from(two.data, 'base64'));
      expect([small.width, small.height]).toEqual([one.width, one.height]);
      expect([large.width, large.height]).toEqual([
        one.width * 2,
        one.height * 2,
      ]);
      expect(small.colorType).toBe(6);
      // The same size as the SVG of the same diagram.
      const svg = (await renderer.render({ code: FLOW })).body;
      expect([small.width, small.height]).toEqual([svg.width, svg.height]);
    });

    it('paints the theme surface, or nothing at all', async () => {
      const solid = (
        await renderer.render({
          code: FLOW,
          format: 'png',
          theme: 'blueprint',
        })
      ).body;
      const [r, g, b] = hexToRgb(themeMeta('blueprint').background);
      expect(inspectPng(Buffer.from(solid.data, 'base64')).corner).toEqual([
        r,
        g,
        b,
        255,
      ]);

      const transparent = (
        await renderer.render({
          code: FLOW,
          format: 'png',
          background: 'transparent',
        })
      ).body;
      expect(
        inspectPng(Buffer.from(transparent.data, 'base64')).corner[3],
      ).toBe(0);
    });
  });

  describe('diagrams that cannot be drawn', () => {
    it('answers with the position of the error, not with an HTTP error', async () => {
      const response = await renderer
        .render({
          code: [
            '%% a comment', // 1
            'flowchart TD', // 2
            '  good --> fine', // 3
            '  fine -> -> broken', // 4
            '',
          ].join('\n'),
        })
        .expect(200);
      expect(response.body.ok).toBe(false);
      expect(response.body.error).toMatchObject({
        message: expect.any(String),
        // The line as written — the comment above it counts.
        line: 4,
      });
      expect(response.body).not.toHaveProperty('data');
    });

    it.each([
      ['empty', '   \n', /empty/i],
      [
        'of an unknown type',
        'spaghetti TD\n  a --> b\n',
        /Unknown diagram type/,
      ],
    ])('explains a diagram that is %s', async (_label, code, message) => {
      const result = (await renderer.render({ code }).expect(200)).body;
      expect(result.ok).toBe(false);
      expect(result.error.message).toMatch(message);
    });
  });

  describe('validation', () => {
    it('accepts a diagram Mermaid can parse', async () => {
      const response = await renderer
        .post('/validate', { code: FLOW })
        .expect(200);
      expect(response.body).toEqual({
        valid: true,
        kind: 'flowchart',
        diagramType: 'flowchart-v2',
      });
    });

    it('points at the line of a syntax error', async () => {
      const response = await renderer
        .post('/validate', {
          code: 'sequenceDiagram\n  Alice->>Bob: Hello\n  Bob-->>\n',
        })
        .expect(200);
      expect(response.body).toMatchObject({
        valid: false,
        kind: 'sequence',
        error: { line: 3 },
      });
    });

    it('says so when there is nothing to parse', async () => {
      const response = await renderer
        .post('/validate', { code: '' })
        .expect(200);
      expect(response.body.valid).toBe(false);
      expect(response.body.error.message).toMatch(/empty/i);
    });
  });

  describe('hostile input', () => {
    it('never lets markup in a diagram become script', async () => {
      const result = (
        await renderer
          .render({
            code: [
              'flowchart TD',
              '  a["<img src=x onerror=alert(1)>Image"] --> b["<script>alert(2)</script>Script"]',
              '  b --> c["<iframe src=javascript:alert(3)></iframe>Frame"]',
              '  click a href "javascript:alert(4)"',
              '',
            ].join('\n'),
          })
          .expect(200)
      ).body;
      expect(result.ok).toBe(true);
      const svg: string = result.data;
      expect(svg).not.toMatch(/<script/i);
      expect(svg).not.toMatch(/<iframe/i);
      expect(svg).not.toMatch(/onerror\s*=/i);
      expect(svg).not.toMatch(/javascript:/i);
    });

    it('cannot be made to fetch anything', async () => {
      let hits = 0;
      const trap: Server = createServer((_request, response) => {
        hits++;
        response.end();
      });
      await new Promise<void>((resolve) =>
        trap.listen(0, '127.0.0.1', resolve),
      );
      const { port } = trap.address() as AddressInfo;
      const url = `http://127.0.0.1:${port}/pixel.png`;
      try {
        for (const format of ['svg', 'png'] as const) {
          const result = (
            await renderer
              .render({
                format,
                code: [
                  'flowchart TD',
                  `  a["<img src='${url}'>Tracked"] --> b`,
                  `  style a fill:url(${url})`,
                  '',
                ].join('\n'),
              })
              .expect(200)
          ).body;
          // Whether Mermaid accepts the styling or not, nothing is fetched.
          expect(typeof result.ok).toBe('boolean');
        }
        expect(hits).toBe(0);
      } finally {
        await new Promise((resolve) => trap.close(resolve));
      }
    });

    it.each([
      ['an unknown format', { format: 'gif' }],
      ['an unknown theme', { theme: 'neon' }],
      ['an unknown layout', { layout: 'spiral' }],
      ['a scale that is too large', { scale: 40 }],
      ['a scale that is not a number', { scale: '2' }],
      ['an unknown background', { background: 'url(http://x)' }],
      ['code that is not text', { code: { toString: 'x' } }],
      [
        'code beyond 1 MB',
        { code: `flowchart TD\n${'%% pad\n'.repeat(160_000)}` },
      ],
      ['an unknown field', { evaluate: 'process.exit()' }],
    ])('rejects %s', async (_label, override) => {
      const response = await renderer.post('/render', {
        format: 'svg',
        theme: 'default',
        layout: 'elk',
        scale: 1,
        background: 'solid',
        code: FLOW,
        ...override,
      });
      expect(response.status).toBe(400);
      // The submitted source is never echoed back.
      expect(JSON.stringify(response.body)).not.toContain('Order placed');
    });
  });

  it('draws several diagrams at the same time', async () => {
    const results = await Promise.all(
      Array.from({ length: 6 }, (_unused, index) =>
        renderer.render({
          code: `flowchart LR\n  a${index}[Job ${index}] --> done\n`,
        }),
      ),
    );
    results.forEach((response, index) => {
      expect(response.status).toBe(200);
      expect(response.body.ok).toBe(true);
      expect(response.body.data).toContain(`Job ${index}`);
    });
  });
});

describe('Renderer limits (e2e, headless Chromium)', () => {
  /** Far more than can be laid out within the time limit below. */
  const ENORMOUS =
    'flowchart TD\n' +
    Array.from(
      { length: 4000 },
      (_unused, index) => `  n${index}[Node ${index}] --> n${index + 1}`,
    ).join('\n') +
    '\n';
  let renderer: TestRenderer;

  beforeAll(async () => {
    renderer = await startRenderer({
      RENDERER_POOL_SIZE: '1',
      RENDERER_QUEUE_LIMIT: '0',
      RENDERER_TIMEOUT_MS: '1500',
    });
  });
  afterAll(() => renderer.close());

  it('gives up on a diagram that takes too long, and carries on', async () => {
    const started = Date.now();
    const response = await renderer.render({ code: ENORMOUS });
    expect(response.status).toBe(504);
    expect(response.body.code).toBe('render_timeout');
    expect(Date.now() - started).toBeLessThan(10_000);

    // The stuck page was thrown away; the next job gets a working one.
    const next = await renderer
      .post('/validate', { code: 'flowchart TD\n  a --> b\n' })
      .expect(200);
    expect(next.body.valid).toBe(true);
  });

  it('turns work away when every page is busy and nothing may wait', async () => {
    // (A request is only sent once something waits for it: hence `then`.)
    const slow = renderer.render({ code: ENORMOUS }).then((sent) => sent);
    // Let the slow job take the only page.
    await new Promise((resolve) => setTimeout(resolve, 200));
    const refused = await renderer.post('/validate', {
      code: 'flowchart TD\n  a --> b\n',
    });
    expect(refused.status).toBe(503);
    expect(refused.body.code).toBe('renderer_busy');
    expect((await slow).status).toBe(504);
  });
});
