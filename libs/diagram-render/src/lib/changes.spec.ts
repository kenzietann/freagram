import { CHANGES_ATTRIBUTE, CHANGE_ATTRIBUTE, markChanges } from './changes';
import { indexDiagram } from './locate';

const SVG = 'http://www.w3.org/2000/svg';

function drawing(): SVGSVGElement {
  const host = document.createElement('div');
  host.innerHTML = `
    <svg xmlns="${SVG}" id="d" viewBox="0 0 400 200">
      <g class="clusters">
        <g class="cluster" id="d-box"><rect></rect></g>
      </g>
      <g class="edgePaths">
        <path data-edge="true" data-id="L_A_B_0" d="M0,0 L1,1"></path>
      </g>
      <g class="nodes">
        <g class="node" id="d-flowchart-A-0"></g>
        <g class="node" id="d-flowchart-B-1"></g>
      </g>
    </svg>`;
  document.body.appendChild(host);
  return host.querySelector('svg') as unknown as SVGSVGElement;
}

describe('markChanges', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('marks what was removed or changed, and clears the marks again', () => {
    const svg = drawing();
    const index = indexDiagram('flowchart', svg);
    if (!index) throw new Error('no index');
    const mark = (selector: string) =>
      svg.querySelector(selector)?.getAttribute(CHANGE_ATTRIBUTE) ?? null;

    markChanges(svg, index, {
      removed: { nodes: ['B'], edges: ['L_A_B_0'], groups: [] },
      changed: { nodes: ['A'], groups: ['box'] },
    });
    expect(svg.hasAttribute(CHANGES_ATTRIBUTE)).toBe(true);
    expect(mark('#d-flowchart-B-1')).toBe('removed');
    expect(mark('[data-id="L_A_B_0"]')).toBe('removed');
    expect(mark('#d-flowchart-A-0')).toBe('changed');
    expect(mark('#d-box')).toBe('changed');

    markChanges(svg, index, null);
    expect(svg.hasAttribute(CHANGES_ATTRIBUTE)).toBe(false);
    expect(svg.querySelectorAll(`[${CHANGE_ATTRIBUTE}]`)).toHaveLength(0);
  });
});
