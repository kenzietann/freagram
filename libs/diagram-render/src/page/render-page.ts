/**
 * The script that runs inside the renderer service's headless browser pages.
 *
 * It is not part of the library's public interface (`index.ts`): it is an
 * entry point of its own, bundled — with Mermaid, DOMPurify and the diagram
 * font — into one file by `scripts/build-render-page.mjs`. The renderer
 * service loads that file into its pages and calls the three functions it
 * puts on `window.__freagram`.
 *
 * Everything is drawn with the code the web app draws with (this library),
 * so an image from the API is the image the editor would export.
 */
import {
  embeddedFontCss,
  rasterize,
  renderDiagram,
  standaloneSvg,
  toDiagramError,
  waitForDiagramFonts,
} from '../index';
import {
  type RenderPageApi,
  buildMermaidConfig,
  detectDiagramKind,
  themeMeta,
} from '@freagram/shared';
import mermaid, { type MermaidConfig } from 'mermaid';
// The diagram font, inlined into the bundle's style sheet as data: URLs.
import '@fontsource-variable/plus-jakarta-sans/index.css';

declare global {
  interface Window {
    __freagram: RenderPageApi;
  }
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

const fontsReady = waitForDiagramFonts(5000);

window.__freagram = {
  async ready() {
    await fontsReady;
    return true;
  },

  async render(job) {
    await fontsReady;
    const outcome = await renderDiagram(mermaid, job.code, {
      theme: job.theme,
      layout: job.layout,
    });
    if (!outcome.ok) return { ok: false, error: outcome.error };

    const svg = standaloneSvg(outcome, {
      background:
        job.background === 'solid' ? themeMeta(job.theme).background : null,
      fontCss: await embeddedFontCss(outcome.svg.textContent ?? ''),
    });
    if (job.format === 'svg') {
      return {
        ok: true,
        format: 'svg',
        data: `<?xml version="1.0" encoding="UTF-8"?>\n${svg.markup}\n`,
        width: svg.width,
        height: svg.height,
        scale: 1,
      };
    }
    const raster = await rasterize(svg, job.scale);
    return {
      ok: true,
      format: 'png',
      data: await blobToBase64(raster.blob),
      width: raster.width,
      height: raster.height,
      scale: raster.scale,
    };
  },

  async validate(code) {
    const kind = detectDiagramKind(code);
    if (!code.trim()) {
      return {
        valid: false,
        kind,
        error: {
          message:
            'The diagram is empty. Start with a diagram keyword such as flowchart TD.',
          detail: null,
          line: null,
          column: null,
        },
      };
    }
    try {
      mermaid.initialize(
        buildMermaidConfig({
          theme: 'default',
          layout: 'elk',
          kind,
        }) as MermaidConfig,
      );
      const parsed = await mermaid.parse(code);
      return { valid: true, kind, diagramType: parsed.diagramType };
    } catch (error) {
      return { valid: false, kind, error: toDiagramError(error, code) };
    }
  },
};
