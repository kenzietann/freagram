import { arrangeFlowchart } from './arrange';

const SVG = 'http://www.w3.org/2000/svg';

/** A small drawing shaped like Mermaid's: node A, and node B in subgraph `box`. */
function drawing(): SVGSVGElement {
  const host = document.createElement('div');
  host.innerHTML = `
    <svg xmlns="${SVG}" id="d" viewBox="0 0 400 200">
      <g class="root">
        <g class="clusters">
          <g class="cluster" id="d-box">
            <rect x="190" y="30" width="120" height="80"></rect>
            <g class="cluster-label" transform="translate(230, 35)"></g>
          </g>
        </g>
        <g class="edgePaths">
          <path data-edge="true" data-id="L_A_box_0" d="M90,70 L190,70"></path>
          <path data-edge="true" data-id="L_A_B_0" d="M90,70 L210,70"></path>
        </g>
        <g class="edgeLabels"></g>
        <g class="nodes">
          <g class="node" id="d-flowchart-A-0" transform="translate(50, 70)">
            <rect x="-40" y="-20" width="80" height="40"></rect>
          </g>
          <g class="node" id="d-flowchart-B-1" transform="translate(250, 70)">
            <rect x="-40" y="-20" width="80" height="40"></rect>
          </g>
        </g>
      </g>
    </svg>`;
  document.body.appendChild(host);
  return host.querySelector('svg') as unknown as SVGSVGElement;
}

const CODE =
  'flowchart LR\n  subgraph box [Box]\n    B\n  end\n  A --> box\n  A --> B\n';

const line = (svg: SVGSVGElement, id: string) =>
  svg.querySelector(`path[data-id="${id}"]`) as Element;
const ends = (path: Element) => {
  const n = (path.getAttribute('d') ?? '').match(/-?\d*\.?\d+/g)!.map(Number);
  return {
    start: { x: n[0], y: n[1] },
    end: { x: n[n.length - 2], y: n[n.length - 1] },
  };
};

describe('arrangeFlowchart', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('keeps a line that ends on a subgraph attached when its other end moves', () => {
    const svg = drawing();
    arrangeFlowchart(svg, CODE, { nodes: { A: [0, 100] }, edges: {} });

    const { start, end } = ends(line(svg, 'L_A_box_0'));
    // It leaves A where A is now (centre 50,170)…
    expect(Math.abs(start.x - 50) <= 40 && Math.abs(start.y - 170) <= 20).toBe(
      true,
    );
    // …and reaches the box, which stayed where it was.
    expect(end.x).toBeGreaterThanOrEqual(190);
    expect(end.x).toBeLessThanOrEqual(310);
    expect(end.y).toBeGreaterThanOrEqual(30);
    expect(end.y).toBeLessThanOrEqual(110);
  });

  it('follows a subgraph that moves with what is in it', () => {
    const svg = drawing();
    arrangeFlowchart(svg, CODE, { nodes: { B: [0, 60] }, edges: {} });

    const box = svg.querySelector('#d-box > rect') as Element;
    expect(box.getAttribute('y')).toBe('90');
    const { end } = ends(line(svg, 'L_A_box_0'));
    expect(end.y).toBeGreaterThanOrEqual(90);
    expect(end.y).toBeLessThanOrEqual(170);
  });

  it('moves the whole line when both its ends moved by as much', () => {
    const svg = drawing();
    arrangeFlowchart(svg, CODE, {
      nodes: { A: [10, 20], B: [10, 20] },
      edges: {},
    });
    expect(line(svg, 'L_A_box_0').getAttribute('transform')).toBe(
      'translate(10, 20)',
    );
  });

  it('puts the drawing back as Mermaid made it when nothing is moved', () => {
    const svg = drawing();
    arrangeFlowchart(svg, CODE, { nodes: { A: [0, 100] }, edges: {} });
    arrangeFlowchart(svg, CODE, { nodes: {}, edges: {} });
    expect(line(svg, 'L_A_box_0').getAttribute('d')).toBe('M90,70 L190,70');
    expect(svg.querySelector('#d-box > rect')?.getAttribute('y')).toBe('30');
  });
});
