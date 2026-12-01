import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import type {
  RenderPageApi,
  RendererJob,
  RendererResult,
  ValidationResultDto,
} from '@freagram/shared';
import { type Browser, type Page, chromium } from 'playwright-core';
import { RendererConfig } from '../config/renderer-config';
import type { RenderPage, RenderPageFactory } from './render-page';

/**
 * Where the bundled page script lives: next to the compiled service (in the
 * build output and the Docker image) or in the source tree (tests, and
 * `RENDERER_PAGE_DIR` for anything unusual).
 */
function pageAssetsDirectory(): string {
  const candidates = [
    process.env['RENDERER_PAGE_DIR'],
    path.join(__dirname, 'assets', 'generated'),
    path.join(__dirname, '..', 'assets', 'generated'),
    path.join(process.cwd(), 'backend/renderer/src/assets/generated'),
    path.join(process.cwd(), 'src/assets/generated'),
  ].filter((candidate): candidate is string => !!candidate);
  const found = candidates.find((directory) =>
    existsSync(path.join(directory, 'render-page.js')),
  );
  if (!found) {
    throw new Error(
      'The render page bundle is missing. Build it with: node scripts/build-render-page.mjs',
    );
  }
  return found;
}

/**
 * The document every render page starts from: the bundled script and style
 * sheet, inline, under a Content-Security-Policy that allows nothing else —
 * no other script, no network, no frames.
 */
function buildPageHtml(): string {
  const directory = pageAssetsDirectory();
  const script = readFileSync(path.join(directory, 'render-page.js'), 'utf8');
  const style = readFileSync(path.join(directory, 'render-page.css'), 'utf8');
  const nonce = randomBytes(16).toString('base64');
  const csp = [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    "style-src 'unsafe-inline'",
    'img-src data: blob:',
    'font-src data:',
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
    '<title>Freagram renderer</title>',
    // A closing tag inside the text would end the element early.
    `<style>${style.replace(/<\/style/gi, '<\\/style')}</style>`,
    '</head><body>',
    `<script nonce="${nonce}">${script.replace(/<\/script/gi, '<\\/script')}</script>`,
    '</body></html>',
  ].join('');
}

const CHROMIUM_ARGS = [
  '--disable-background-networking',
  '--disable-component-update',
  '--disable-default-apps',
  '--disable-dev-shm-usage',
  '--disable-extensions',
  '--disable-sync',
  '--no-first-run',
  '--mute-audio',
];

class ChromiumRenderPage implements RenderPage {
  constructor(private readonly page: Page) {}

  render(job: RendererJob): Promise<RendererResult> {
    return this.page.evaluate(
      (input) =>
        (
          globalThis as unknown as { __freagram: RenderPageApi }
        ).__freagram.render(input),
      job,
    );
  }

  validate(code: string): Promise<ValidationResultDto> {
    return this.page.evaluate(
      (input) =>
        (
          globalThis as unknown as { __freagram: RenderPageApi }
        ).__freagram.validate(input),
      code,
    );
  }

  async close(): Promise<void> {
    try {
      // Closing the context ends the page's process, whatever it is doing.
      await this.page.context().close();
    } catch {
      // Already gone (browser closed or crashed).
    }
  }
}

/**
 * Opens render pages in one shared headless Chromium, started on first use
 * and restarted if it ever goes away.
 *
 * Each page lives in its own browser context that is offline, has every
 * request blocked, and loads nothing but the inline bundle: a diagram cannot
 * make the renderer fetch anything, from the internet or the internal
 * network.
 */
@Injectable()
export class ChromiumPageFactory implements RenderPageFactory {
  private readonly logger = new Logger('Chromium');
  private browser: Promise<Browser> | null = null;
  private running = false;
  private failed = false;
  private html: string | null = null;

  constructor(private readonly config: RendererConfig) {}

  get state(): 'idle' | 'up' | 'down' {
    if (this.running) return 'up';
    return this.failed ? 'down' : 'idle';
  }

  async create(): Promise<RenderPage> {
    this.html ??= buildPageHtml();
    const browser = await this.launch();
    const context = await browser.newContext({
      offline: true,
      serviceWorkers: 'block',
      acceptDownloads: false,
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
    });
    try {
      await context.route('**/*', (route) => route.abort());
      const page = await context.newPage();
      await page.setContent(this.html, { waitUntil: 'load' });
      await page.evaluate(() =>
        (
          globalThis as unknown as { __freagram: RenderPageApi }
        ).__freagram.ready(),
      );
      return new ChromiumRenderPage(page);
    } catch (error) {
      await context.close().catch(() => undefined);
      throw error;
    }
  }

  async shutdown(): Promise<void> {
    const browser = this.browser;
    this.browser = null;
    this.running = false;
    if (!browser) return;
    try {
      await (await browser).close();
    } catch {
      // Never started, or already gone.
    }
  }

  private launch(): Promise<Browser> {
    this.browser ??= this.start().then(
      (browser) => {
        this.running = true;
        this.failed = false;
        browser.on('disconnected', () => {
          // Crashed or was killed: the next page starts a new one.
          this.logger.warn(
            'Chromium went away; it will be restarted on demand',
          );
          this.browser = null;
          this.running = false;
        });
        return browser;
      },
      (error: unknown) => {
        this.browser = null;
        this.failed = true;
        throw error;
      },
    );
    return this.browser;
  }

  private async start(): Promise<Browser> {
    const sandbox = this.config.chromiumSandbox;
    const launch = (chromiumSandbox: boolean) =>
      chromium.launch({ headless: true, chromiumSandbox, args: CHROMIUM_ARGS });

    if (sandbox !== 'auto') return launch(sandbox);
    try {
      return await launch(true);
    } catch (error) {
      // Typically a Linux host that forbids unprivileged user namespaces.
      this.logger.warn(
        'Chromium could not start with its sandbox; starting it without. ' +
          'Run the renderer in a locked-down container (see the Dockerfile) ' +
          'or set RENDERER_CHROMIUM_SANDBOX explicitly. ' +
          `Reason: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`,
      );
      return launch(false);
    }
  }
}
