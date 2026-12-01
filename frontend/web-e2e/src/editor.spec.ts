import { type Page, expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';
import {
  backToDashboard,
  boxOf,
  createFromTemplate,
  csrfToken,
  diagramIdOf,
  drawing,
  expectSaved,
  problem,
  setSource,
  source,
} from './support/editor';

test.describe('editor', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, newIdentity());
    await createFromTemplate(page, 'Flowchart');
  });

  test('renders live while typing, saves by itself and survives a reload', async ({
    page,
  }) => {
    await expect(drawing(page)).toContainText('Request received');

    await setSource(
      page,
      'flowchart TD\n    zebra[Zebra crossing] --> yak[Yak shaving]\n',
    );
    // No save button, no refresh: the canvas follows the source.
    await expect(drawing(page)).toContainText('Zebra crossing');
    await expect(drawing(page)).toContainText('Yak shaving');
    await expect(drawing(page)).not.toContainText('Request received');
    await expectSaved(page);

    await page.reload();
    await expect(source(page)).toContainText('Zebra crossing');
    await expect(drawing(page)).toContainText('Yak shaving');
  });

  test('marks a syntax error on the right line and keeps the last good drawing', async ({
    page,
  }) => {
    await setSource(
      page,
      [
        '---', // 1
        'title: Offsets', // 2
        '---', // 3
        '%% a comment', // 4
        'flowchart TD', // 5
        '    %% another comment', // 6
        '    good[Still here] --> fine', // 7
        '',
      ].join('\n'),
    );
    await expect(drawing(page)).toContainText('Still here');
    await expect(problem(page)).toBeHidden();

    // Mermaid strips the front matter and comments before parsing; the
    // marker must still land on the line as the user sees it.
    await source(page).press('ControlOrMeta+End');
    await page.keyboard.type('    fine -> -> broken');

    await expect(problem(page)).toContainText('Line 8');
    await expect(
      page.locator('.cm-line').nth(7).locator('.cm-lintRange-error'),
    ).toBeVisible();
    await expect(page.locator('.cm-lintRange-error')).toHaveCount(1);
    // The drawing from before the mistake stays, visibly out of date.
    await expect(drawing(page)).toContainText('Still here');
    await expect(page.locator('fg-diagram-canvas .content')).toHaveClass(
      /is-stale/,
    );

    await problem(page).getByRole('button', { name: 'Show details' }).click();
    await expect(page.locator('.problem__detail')).toBeVisible();

    // Fixing the line clears everything.
    // Focus is on the details button now: go back to the end of the source.
    await source(page).press('ControlOrMeta+End');
    await page.keyboard.press('Shift+Home');
    await page.keyboard.type('    fine --> mended[Mended]');
    await expect(problem(page)).toBeHidden();
    await expect(drawing(page)).toContainText('Mended');
    await expect(page.locator('.cm-lintRange-error')).toHaveCount(0);
  });

  test('explains an unknown diagram type', async ({ page }) => {
    await setSource(page, 'this is not a diagram\n');
    await expect(problem(page)).toContainText('Unknown diagram type');
    await expect(problem(page)).toContainText('Line 1');
  });

  test('theme, layout and direction are applied at once and remembered', async ({
    page,
  }) => {
    const canvas = page.locator('fg-diagram-canvas');
    await expect(canvas).not.toHaveClass(/is-dark/);

    await page.getByRole('button', { name: /^Diagram theme:/ }).click();
    await page.getByRole('menuitemradio', { name: 'Blueprint' }).click();
    await expect(canvas).toHaveClass(/is-dark/);
    // A dark theme for the diagram turns the whole app dark with it.
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page
      .getByRole('group', { name: 'Layout engine' })
      .getByRole('button', { name: 'Dagre' })
      .click();
    await page.getByRole('button', { name: 'Left to right' }).click();
    await expect(source(page)).toContainText('flowchart LR');
    await expectSaved(page);

    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Diagram theme: Blueprint' }),
    ).toBeVisible();
    await expect(canvas).toHaveClass(/is-dark/);
    await expect(
      page
        .getByRole('group', { name: 'Layout engine' })
        .getByRole('button', { name: 'Dagre' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.getByRole('button', { name: 'Left to right' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(source(page)).toContainText('flowchart LR');
  });

  test('the canvas is always as light or dark as the app around it', async ({
    page,
  }) => {
    const canvas = page.locator('fg-diagram-canvas');
    await page.getByRole('button', { name: /^Diagram theme:/ }).click();
    await page.getByRole('menuitemradio', { name: 'Blueprint' }).click();
    await expect(canvas).toHaveClass(/is-dark/);
    await expectSaved(page);

    // The app turns light: the diagram is shown in Blueprint's light twin.
    await page
      .getByRole('button', { name: 'Switch to the light theme' })
      .click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(canvas).not.toHaveClass(/is-dark/);
    await expect(
      page.getByRole('button', { name: 'Diagram theme: Blueline' }),
    ).toBeVisible();

    // And back.
    await page
      .getByRole('button', { name: 'Switch to the dark theme' })
      .click();
    await expect(canvas).toHaveClass(/is-dark/);
    await expect(
      page.getByRole('button', { name: 'Diagram theme: Blueprint' }),
    ).toBeVisible();
  });

  test('a left-to-right flowchart is wider than tall, and the other way round', async ({
    page,
  }) => {
    const size = async () => {
      const box = await drawing(page).evaluate((svg) => ({
        width: Number(svg.getAttribute('width')),
        height: Number(svg.getAttribute('height')),
        id: svg.id,
      }));
      return box;
    };
    const vertical = await size();
    expect(vertical.height).toBeGreaterThan(vertical.width);

    await page.getByRole('button', { name: 'Left to right' }).click();
    await expect.poll(async () => (await size()).id).not.toBe(vertical.id);
    const horizontal = await size();
    expect(horizontal.width).toBeGreaterThan(horizontal.height);
  });

  test('the title is renamed in place', async ({ page }) => {
    const title = page.getByLabel('Diagram title');
    await expect(title).toHaveValue('Request flow');
    await title.fill('Order pipeline');
    await title.press('Enter');
    await expect(page).toHaveTitle('Order pipeline — Freagram');

    // Escape abandons an edit.
    await title.fill('Never mind');
    await title.press('Escape');
    await expect(title).toHaveValue('Order pipeline');

    await backToDashboard(page);
    await expect(
      page.locator('fg-diagram-card').filter({ hasText: 'Order pipeline' }),
    ).toBeVisible();
  });

  test('the code panel can be hidden, shown and resized', async ({ page }) => {
    const panel = page.getByRole('region', { name: 'Mermaid source' });
    const canvasWidth = async () =>
      (await boxOf(page.locator('fg-diagram-canvas'))).width;
    const before = await canvasWidth();

    await page.getByRole('button', { name: 'Hide code panel' }).click();
    await expect(panel).toBeHidden();
    expect(await canvasWidth()).toBeGreaterThan(before + 200);

    // Ctrl/Cmd + \ toggles it from anywhere.
    await page.keyboard.press('ControlOrMeta+\\');
    await expect(panel).toBeVisible();
    await page.keyboard.press('ControlOrMeta+\\');
    await expect(panel).toBeHidden();
    await page.getByRole('button', { name: 'Show code' }).click();
    await expect(panel).toBeVisible();

    const splitter = page.getByRole('separator', { name: 'Resize code panel' });
    const start = Number(await splitter.getAttribute('aria-valuenow'));
    await splitter.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(splitter).toHaveAttribute('aria-valuenow', String(start + 48));

    // Dragging works too, and the width is remembered.
    const box = await boxOf(splitter);
    await page.mouse.move(box.x + box.width / 2, box.y + 200);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 220, { steps: 5 });
    await page.mouse.up();
    const dragged = Number(await splitter.getAttribute('aria-valuenow'));
    expect(dragged).toBeGreaterThan(start + 100);

    await page.reload();
    await expect(
      page.getByRole('separator', { name: 'Resize code panel' }),
    ).toHaveAttribute('aria-valuenow', String(dragged));
  });

  test('the canvas zooms and pans', async ({ page }) => {
    const level = page.getByRole('button', { name: /^Zoom \d+%/ });
    const percent = async () =>
      Number((await level.textContent())?.replace('%', '').trim());
    const position = () => boxOf(drawing(page));

    const fitted = await percent();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect.poll(percent).toBeGreaterThan(fitted);
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await expect.poll(percent).toBeLessThan(fitted);

    await page
      .getByRole('button', { name: 'Actual size, 1:1', exact: true })
      .click();
    await expect(level).toHaveText('100%');
    await page.getByRole('button', { name: 'Fit to screen' }).click();
    await expect.poll(percent).toBe(fitted);

    // Wheel: zoom towards the pointer.
    const viewport = page.getByRole('group', { name: 'Diagram canvas' });
    const area = await boxOf(viewport);
    await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
    await page.mouse.wheel(0, -300);
    await expect.poll(percent).toBeGreaterThan(fitted);

    // Drag: pan.
    const before = await position();
    await page.mouse.down();
    await page.mouse.move(
      area.x + area.width / 2 + 90,
      area.y + area.height / 2 + 40,
      { steps: 4 },
    );
    await page.mouse.up();
    const after = await position();
    expect(Math.round(after.x - before.x)).toBe(90);
    expect(Math.round(after.y - before.y)).toBe(40);

    // Keyboard, with the canvas focused.
    await viewport.focus();
    await page.keyboard.press('0');
    await expect.poll(percent).toBe(fitted);
    await page.keyboard.press('1');
    await expect(level).toHaveText('100%');
  });

  test('redrawing while typing does not move a view the user chose', async ({
    page,
  }) => {
    await page
      .getByRole('button', { name: 'Actual size, 1:1', exact: true })
      .click();
    const level = page.getByRole('button', { name: /^Zoom \d+%/ });
    await expect(level).toHaveText('100%');

    await setSource(
      page,
      'flowchart TD\n' +
        Array.from(
          { length: 12 },
          (_, i) => `    n${i}[Step ${i}] --> n${i + 1}[Step ${i + 1}]`,
        ).join('\n') +
        '\n',
    );
    await expect(drawing(page)).toContainText('Step 12');
    await expect(level).toHaveText('100%');
  });

  /**
   * Normally a diagram is edited live, and a change made elsewhere simply
   * appears (see collab.spec.ts). Where the live service cannot be reached,
   * the editor saves through the REST API — and must then never overwrite
   * what somebody else saved in the meantime.
   */
  async function withoutLiveService(page: Page): Promise<void> {
    await page.routeWebSocket(/\/ws\/diagrams\//, (socket) => {
      void socket.close({ code: 4429, reason: 'Too many connections' });
    });
    await page.reload();
    await expect(
      page.getByText('Live collaboration is not available right now'),
    ).toBeVisible();
  }

  test('without the live service, a change made elsewhere is never silently overwritten', async ({
    page,
  }) => {
    const id = diagramIdOf(page);
    await expectSaved(page);
    await withoutLiveService(page);

    // An agent (or another tab) saves a new version behind the editor's back.
    const elsewhere = await page.request.patch(`/api/v1/diagrams/${id}`, {
      headers: { 'X-CSRF-Token': await csrfToken(page) },
      data: {
        code: 'flowchart TD\n    agent[Written by an agent] --> done\n',
        version: 1,
      },
    });
    expect(elsewhere.status()).toBe(200);

    await setSource(
      page,
      'flowchart TD\n    human[Typed by a human] --> done\n',
    );
    const banner = page
      .getByRole('alert')
      .filter({ hasText: 'changed somewhere else' });
    await expect(banner).toBeVisible();
    await expect(page.locator('fg-save-status')).toHaveText(
      'Changed elsewhere',
    );

    // The server still has the agent's version.
    const stored = await (
      await page.request.get(`/api/v1/diagrams/${id}`)
    ).json();
    expect(stored.code).toContain('Written by an agent');

    await banner.getByRole('button', { name: 'Load their version' }).click();
    await expect(source(page)).toContainText('Written by an agent');
    await expect(drawing(page)).toContainText('Written by an agent');
    await expectSaved(page);
    await expect(banner).toBeHidden();
  });

  test('without the live service, the user can choose to overwrite the other version', async ({
    page,
  }) => {
    const id = diagramIdOf(page);
    await expectSaved(page);
    await withoutLiveService(page);
    await page.request.patch(`/api/v1/diagrams/${id}`, {
      headers: { 'X-CSRF-Token': await csrfToken(page) },
      data: { code: 'flowchart TD\n    theirs --> x\n', version: 1 },
    });

    await setSource(page, 'flowchart TD\n    mine[Mine wins] --> x\n');
    await page.getByRole('button', { name: 'Overwrite with mine' }).click();
    await expectSaved(page);
    const stored = await (
      await page.request.get(`/api/v1/diagrams/${id}`)
    ).json();
    expect(stored.code).toContain('Mine wins');
    expect(stored.version).toBe(3);
  });

  test('Ctrl/Cmd+S saves immediately', async ({ page }) => {
    const id = diagramIdOf(page);
    await setSource(
      page,
      'flowchart TD\n    quick[Saved on demand] --> done\n',
    );
    await page.keyboard.press('ControlOrMeta+s');
    await expectSaved(page);
    const stored = await (
      await page.request.get(`/api/v1/diagrams/${id}`)
    ).json();
    expect(stored.code).toContain('Saved on demand');
  });

  test('autocomplete offers constructs for the diagram being edited', async ({
    page,
  }) => {
    await source(page).press('ControlOrMeta+End');
    await page.keyboard.type('    subg');
    const completions = page.locator('.cm-tooltip-autocomplete');
    await expect(completions).toContainText('subgraph');
    await page.keyboard.press('Enter');
    await expect(source(page)).toContainText('subgraph name');
    await expect(source(page)).toContainText('end');
  });
});

test.describe('editor security', () => {
  test('hostile diagram content is drawn as text, never executed', async ({
    page,
  }) => {
    const violations: string[] = [];
    page.on('console', (message) => {
      violations.push(
        ...[message.text()].filter((text) =>
          /Content Security Policy/i.test(text),
        ),
      );
    });
    await signIn(page, newIdentity());
    await createFromTemplate(page, 'Flowchart');

    await setSource(
      page,
      [
        'flowchart TD',
        '    a["<img src=x onerror=window.__pwned=1>"] --> b["<script>window.__pwned=2</script>visible"]',
        '    b --> c["<iframe src=javascript:window.__pwned=3></iframe>"]',
        '    click a href "javascript:window.__pwned=4"',
        '    click b call window.__pwned()',
        '',
      ].join('\n'),
    );
    await expect(drawing(page)).toContainText('visible');

    const page_state = await page.evaluate(() => ({
      pwned: (window as unknown as { __pwned?: unknown }).__pwned,
      scripts: document.querySelectorAll('fg-diagram-canvas script').length,
      frames: document.querySelectorAll('fg-diagram-canvas iframe').length,
      handlers: [...document.querySelectorAll('fg-diagram-canvas *')].filter(
        (node) =>
          [...node.attributes].some((attribute) =>
            attribute.name.startsWith('on'),
          ),
      ).length,
      scriptLinks: [...document.querySelectorAll('fg-diagram-canvas a')].filter(
        (link) =>
          /^\s*javascript:/i.test(
            link.getAttribute('href') ?? link.getAttribute('xlink:href') ?? '',
          ),
      ).length,
    }));
    expect(page_state).toEqual({
      pwned: undefined,
      scripts: 0,
      frames: 0,
      handlers: 0,
      scriptLinks: 0,
    });

    // Clicking around the drawing must not trigger anything either.
    const box = await boxOf(drawing(page));
    await page.mouse.click(box.x + box.width / 2, box.y + 30);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height - 30);
    expect(
      await page.evaluate(
        () => (window as unknown as { __pwned?: unknown }).__pwned,
      ),
    ).toBeUndefined();
  });

  test('the app is served with a strict Content Security Policy', async ({
    page,
  }) => {
    const response = await page.request.get('/login');
    const policy = response.headers()['content-security-policy'];
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("script-src 'self'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain('unsafe-eval');
    expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/);
  });
});
