import type { Provider } from '@angular/core';
import { CommentsApi } from '../../core/api/comments.api';
import { HttpErrorResponse } from '@angular/common/http';
import { openVisualDocument } from '@freagram/diagram-edit';
import type { DiagramDto } from '@freagram/shared';
import type {
  RenderOutcome,
  RenderedDiagram,
} from '../../core/mermaid/mermaid-renderer';

/** Test data and fakes shared by the editor specs. */
export function aDiagram(overrides: Partial<DiagramDto> = {}): DiagramDto {
  const code = overrides.code ?? 'flowchart TD\n  A --> B\n';
  return {
    id: 'd1',
    title: 'Checkout flow',
    kind: 'flowchart',
    theme: 'default',
    layout: 'elk',
    folderId: null,
    isFavorite: false,
    version: 1,
    excerpt: code,
    sizeBytes: code.length,
    parts: 0,
    ownerId: 'u1',
    ownerName: 'Ada Lovelace',
    role: 'owner',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    deletedAt: null,
    code,
    ...overrides,
  };
}

export function aRender(label = 'ok'): RenderedDiagram {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('data-label', label);
  return {
    ok: true,
    svg,
    width: 400,
    height: 200,
    diagramType: 'flowchart-v2',
  };
}

const SVG = 'http://www.w3.org/2000/svg';

/**
 * A drawing with the parts of the source where Mermaid would put them — as
 * far as the visual editor looks at an SVG: the ids and attributes it finds
 * nodes, edges, participants… by. (That those are what the real Mermaid
 * writes is checked in the renderer's end-to-end tests.)
 */
export function aDrawing(code: string): RenderedDiagram {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('id', 'fg-diagram-1');
  svg.setAttribute('data-label', code);
  const draw = (
    parent: Element,
    tag: string,
    attributes: Record<string, string> = {},
    text?: string,
  ) => {
    const element = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) {
      element.setAttribute(name, value);
    }
    if (text !== undefined) element.textContent = text;
    parent.appendChild(element);
    return element;
  };

  const source = openVisualDocument(code);
  const of = (type: string) =>
    (source?.elements ?? []).filter((element) => element.ref.type === type);
  if (source?.kind === 'flowchart' || source?.kind === 'er') {
    // In the order Mermaid paints them: groups, edges, their labels, nodes.
    for (const group of of('group')) {
      const cluster = draw(svg, 'g', {
        class: 'cluster',
        id: `fg-diagram-1-${group.ref.id}`,
      });
      draw(cluster, 'rect');
      draw(
        draw(cluster, 'g', { class: 'cluster-label' }),
        'text',
        {},
        group.text,
      );
    }
    for (const edge of of('edge')) {
      draw(svg, 'path', {
        'data-edge': 'true',
        'data-id': edge.ref.id,
        d: 'M0,0L10,10',
      });
    }
    for (const edge of of('edge')) {
      const holder = draw(svg, 'g', { class: 'edgeLabel' });
      draw(holder, 'g', { class: 'label', 'data-id': edge.ref.id }, edge.text);
    }
    const prefix = source.kind === 'er' ? 'entity' : 'flowchart';
    of('node').forEach((node, index) => {
      const drawn = draw(svg, 'g', {
        class: 'node',
        id: `fg-diagram-1-${prefix}-${node.ref.id}-${index}`,
      });
      draw(drawn, 'rect');
      draw(drawn, 'g', { class: 'label' }, node.text);
      // An entity's attributes: a row each, and what it says.
      for (const attribute of of('attribute')) {
        if (!attribute.ref.id.startsWith(`${node.ref.id}:`)) continue;
        draw(draw(drawn, 'g', { class: 'row-rect-odd' }), 'rect');
        draw(
          drawn,
          'g',
          { class: 'label attribute-type' },
          attribute.text.replace(/"/g, ''),
        );
      }
    });
  } else if (source?.kind === 'sequence') {
    for (const participant of of('participant')) {
      draw(svg, 'line', {
        'data-et': 'life-line',
        'data-id': participant.ref.id,
        x1: '0',
        y1: '0',
        x2: '0',
        y2: '100',
      });
      const box = draw(svg, 'g', {
        'data-et': 'participant',
        'data-id': participant.ref.id,
      });
      draw(box, 'rect');
      draw(box, 'text', {}, participant.text);
    }
    for (const note of of('note')) {
      const drawn = draw(svg, 'g', { 'data-et': 'note' });
      draw(drawn, 'rect');
      draw(drawn, 'text', {}, note.text);
    }
    for (const message of of('message')) {
      draw(svg, 'text', { class: 'messageText' }, message.text);
      draw(svg, 'line', {
        'data-et': 'message',
        x1: '0',
        y1: '0',
        x2: '100',
        y2: '0',
      });
    }
  }
  return {
    ok: true,
    svg,
    width: 400,
    height: 200,
    diagramType:
      source?.kind === 'sequence'
        ? 'sequence'
        : source?.kind === 'er'
          ? 'er'
          : 'flowchart-v2',
  };
}

/** Stands in for Mermaid: records calls and answers what the test decides. */
export class FakeRenderer {
  readonly calls: Array<{ code: string; theme: string; layout: string }> = [];
  /** Decides the outcome for a given source; default: success. */
  outcome: (code: string) => RenderOutcome = (code) =>
    code.includes('oops')
      ? {
          ok: false,
          error: {
            message: 'Parse error',
            detail: 'Expecting NEWLINE',
            line: 2,
            column: 4,
          },
        }
      : aRender(code);

  render(
    code: string,
    options: { theme: string; layout: string },
  ): Promise<RenderOutcome> {
    this.calls.push({ code, ...options });
    return Promise.resolve(this.outcome(code));
  }
}

export function httpError(
  status: number,
  body: unknown = null,
): HttpErrorResponse {
  return new HttpErrorResponse({ status, statusText: 'x', error: body });
}

export function versionConflict(currentVersion: number): HttpErrorResponse {
  return httpError(409, {
    statusCode: 409,
    code: 'version_conflict',
    message: 'The diagram has changed since the version you started from.',
    currentVersion,
  });
}

/**
 * A diagram without comments, for tests about something else: the editor
 * asks for the comments as it opens, and this answers at once.
 */
export function noComments(): Provider {
  const none = () => Promise.resolve([]);
  return {
    provide: CommentsApi,
    useValue: {
      list: none,
      people: none,
    } satisfies Partial<CommentsApi>,
  };
}
