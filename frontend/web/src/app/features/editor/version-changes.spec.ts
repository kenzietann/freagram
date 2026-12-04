import { Injector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { RenderedDiagram } from '../../core/mermaid/mermaid-renderer';
import { VersionChanges } from './version-changes';

const OLD = 'flowchart LR\n  a[Start] --> b[Old step]\n  b --> c[End]\n';
const NOW = 'flowchart LR\n  a[Begin] --> c[End]\n  c --> d[New]\n';

function drawing(): SVGSVGElement {
  const host = document.createElement('div');
  host.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" id="d">
      <g class="edgePaths">
        <path data-edge="true" data-id="L_a_b_0" d="M0,0 L1,1"></path>
        <path data-edge="true" data-id="L_b_c_0" d="M0,0 L1,1"></path>
      </g>
      <g class="nodes">
        <g class="node" id="d-flowchart-a-0"></g>
        <g class="node" id="d-flowchart-b-1"></g>
        <g class="node" id="d-flowchart-c-2"></g>
      </g>
    </svg>`;
  return host.querySelector('svg') as unknown as SVGSVGElement;
}

describe('VersionChanges', () => {
  it('counts the changes since a version and marks them on its drawing', () => {
    const svg = drawing();
    const preview = signal<string | null>(OLD);
    const rendered = signal<RenderedDiagram | null>({
      svg,
    } as unknown as RenderedDiagram);
    const changes = runInInjectionContext(TestBed.inject(Injector), () => {
      return new VersionChanges({
        previewCode: preview,
        currentCode: () => NOW,
        rendered,
        renderedCode: preview,
      });
    });
    TestBed.tick();
    // a→c and c→d, d / b, a→b and b→c / a.
    expect(changes.counts()).toEqual({ added: 3, removed: 3, changed: 1 });
    const mark = (selector: string) =>
      svg.querySelector(selector)?.getAttribute('data-fg-change') ?? null;
    expect(mark('#d-flowchart-b-1')).toBe('removed');
    expect(mark('[data-id="L_a_b_0"]')).toBe('removed');
    expect(mark('#d-flowchart-a-0')).toBe('changed');
    expect(mark('#d-flowchart-c-2')).toBeNull();

    changes.shown.set(false);
    TestBed.tick();
    expect(mark('#d-flowchart-b-1')).toBeNull();

    // Back on the current version: nothing to count, nothing marked.
    changes.shown.set(true);
    preview.set(null);
    TestBed.tick();
    expect(changes.counts()).toBeNull();
    expect(svg.querySelectorAll('[data-fg-change]')).toHaveLength(0);
  });
});
