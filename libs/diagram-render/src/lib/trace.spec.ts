import { openVisualDocument } from '@freagram/diagram-edit';
import { indexDiagram } from './locate';
import { TRACE_ATTRIBUTE, TRACING_ATTRIBUTE, traceSelection } from './trace';

const SVG = 'http://www.w3.org/2000/svg';
const IDS = ['A', 'B', 'C', 'D', 'E', 'F'];
const CODE = [
  'flowchart LR',
  '  A --> B',
  '  B --> C',
  '  D --> E',
  '  F',
].join('\n');

function drawing(): SVGSVGElement {
  const host = document.createElement('div');
  host.innerHTML = `
    <svg xmlns="${SVG}" id="d" viewBox="0 0 400 200">
      <path data-edge="true" data-id="L_A_B_0" d="M0,0 L1,1"></path>
      <path data-edge="true" data-id="L_B_C_0" d="M0,0 L1,1"></path>
      <path data-edge="true" data-id="L_D_E_0" d="M0,0 L1,1"></path>
      ${IDS.map((id, n) => `<g class="node" id="d-flowchart-${id}-${n}"></g>`).join('')}
    </svg>`;
  document.body.appendChild(host);
  return host.querySelector('svg') as unknown as SVGSVGElement;
}

describe('traceSelection', () => {
  const setUp = () => {
    const svg = drawing();
    const document = openVisualDocument(CODE);
    const index = indexDiagram('flowchart', svg);
    if (!document || !index) throw new Error('not read');
    const lit = () =>
      [...svg.querySelectorAll(`[${TRACE_ATTRIBUTE}="on"]`)]
        .map((part) => part.getAttribute('data-id') ?? part.id.split('-')[2])
        .sort();
    return { svg, document, index, lit };
  };

  it('keeps a node, its lines and what they lead to; the rest steps back', () => {
    const { svg, document, index, lit } = setUp();
    traceSelection(svg, index, document.elements, { type: 'node', id: 'B' });
    expect(svg.hasAttribute(TRACING_ATTRIBUTE)).toBe(true);
    expect(lit()).toEqual(['A', 'B', 'C', 'L_A_B_0', 'L_B_C_0']);
    expect(svg.querySelectorAll(`[${TRACE_ATTRIBUTE}="off"]`)).toHaveLength(4);
  });

  it('keeps a line and its two ends', () => {
    const { svg, document, index, lit } = setUp();
    traceSelection(svg, index, document.elements, {
      type: 'edge',
      id: 'L_D_E_0',
    });
    expect(lit()).toEqual(['D', 'E', 'L_D_E_0']);
  });

  it('fades nothing for what nothing leads to, or once nothing is selected', () => {
    const { svg, document, index } = setUp();
    traceSelection(svg, index, document.elements, { type: 'node', id: 'F' });
    expect(svg.hasAttribute(TRACING_ATTRIBUTE)).toBe(false);

    traceSelection(svg, index, document.elements, { type: 'node', id: 'B' });
    traceSelection(svg, index, document.elements, null);
    expect(svg.hasAttribute(TRACING_ATTRIBUTE)).toBe(false);
    expect(svg.querySelector(`[${TRACE_ATTRIBUTE}]`)).toBeNull();
  });

  it('leaves a small diagram alone', () => {
    const svg = drawing();
    const document = openVisualDocument('flowchart LR\n  A --> B\n');
    const index = indexDiagram('flowchart', svg);
    if (!document || !index) throw new Error('not read');
    traceSelection(svg, index, document.elements, { type: 'node', id: 'A' });
    expect(svg.hasAttribute(TRACING_ATTRIBUTE)).toBe(false);
  });
});
