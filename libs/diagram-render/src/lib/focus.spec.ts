import { flowParts, parseFlowchart } from '@freagram/diagram-edit';
import { FOCUS_ATTRIBUTE, ROLE_ATTRIBUTE, focusPart } from './focus';
import { indexDiagram } from './locate';
import { standaloneSvg } from './standalone-svg';

const SVG = 'http://www.w3.org/2000/svg';

/** Shaped like Mermaid's: A outside, B and C in `box`, D outside. */
function drawing(): SVGSVGElement {
  const host = document.createElement('div');
  host.innerHTML = `
    <svg xmlns="${SVG}" id="d" viewBox="0 0 400 200">
      <g class="clusters">
        <g class="cluster" id="d-box"><rect></rect></g>
      </g>
      <g class="edgePaths">
        <path data-edge="true" data-id="L_A_B_0" d="M0,0 L1,1"></path>
        <path data-edge="true" data-id="L_B_C_0" d="M0,0 L1,1"></path>
        <path data-edge="true" data-id="L_A_D_0" d="M0,0 L1,1"></path>
      </g>
      <g class="nodes">
        <g class="node" id="d-flowchart-A-0"></g>
        <g class="node" id="d-flowchart-B-1"></g>
        <g class="node" id="d-flowchart-C-2"></g>
        <g class="node" id="d-flowchart-D-3"></g>
      </g>
    </svg>`;
  document.body.appendChild(host);
  return host.querySelector('svg') as unknown as SVGSVGElement;
}

const CODE =
  'flowchart LR\n  subgraph box [Box]\n    B --> C\n  end\n  A --> B\n  A --> D\n';

describe('focusPart', () => {
  afterEach(() => (document.body.innerHTML = ''));

  const setUp = () => {
    const svg = drawing();
    const model = parseFlowchart(CODE);
    if (!model) throw new Error('not a flowchart');
    const index = indexDiagram('flowchart', svg);
    if (!index) throw new Error('no index');
    return { svg, model, index, parts: flowParts(model) };
  };
  const role = (svg: SVGSVGElement, selector: string) =>
    svg.querySelector(selector)?.getAttribute(ROLE_ATTRIBUTE);

  it('marks what is in the part, what it joins, and the rest', () => {
    const { svg, model, index, parts } = setUp();
    focusPart(svg, index, model, parts, 'box');

    expect(svg.getAttribute(FOCUS_ATTRIBUTE)).toBe('box');
    expect(role(svg, '#d-box')).toBe('focus');
    expect(role(svg, '#d-flowchart-B-1')).toBe('in');
    expect(role(svg, '#d-flowchart-C-2')).toBe('in');
    expect(role(svg, '[data-id="L_B_C_0"]')).toBe('in');
    expect(role(svg, '#d-flowchart-A-0')).toBe('near');
    expect(role(svg, '[data-id="L_A_B_0"]')).toBe('near');
    expect(role(svg, '#d-flowchart-D-3')).toBe('out');
    expect(role(svg, '[data-id="L_A_D_0"]')).toBe('out');
  });

  it('lets go of everything when no part is looked at', () => {
    const { svg, model, index, parts } = setUp();
    focusPart(svg, index, model, parts, 'box');
    focusPart(svg, index, model, parts, null);
    expect(svg.hasAttribute(FOCUS_ATTRIBUTE)).toBe(false);
    expect(svg.querySelector(`[${ROLE_ATTRIBUTE}]`)).toBeNull();
  });

  it('is not carried into an export', () => {
    const { svg, model, index, parts } = setUp();
    focusPart(svg, index, model, parts, 'box');
    const { markup: exported } = standaloneSvg(
      { svg, width: 400, height: 200 },
      { background: null },
    );
    expect(exported).not.toContain(ROLE_ATTRIBUTE);
    expect(exported).not.toContain(FOCUS_ATTRIBUTE);
  });
});
