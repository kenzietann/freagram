import { detectDiagramKind, locateDiagramHeader } from './diagram-type';

export const FLOW_DIRECTIONS = ['TB', 'LR', 'BT', 'RL'] as const;
export type FlowDirection = (typeof FLOW_DIRECTIONS)[number];

export const FLOW_DIRECTION_LABELS: Record<FlowDirection, string> = {
  TB: 'Top to bottom',
  LR: 'Left to right',
  BT: 'Bottom to top',
  RL: 'Right to left',
};

// "flowchart TD", "graph LR;", "flowchart-elk RL", or just "flowchart".
const HEADER =
  /^(flowchart(?:-elk)?|graph)(?:([ \t]+)(TB|TD|BT|RL|LR))?(?![\w-])/;

/**
 * The direction a flowchart is drawn in, or null if the source is not a
 * flowchart. `TD` is Mermaid's alias for `TB`; no direction means `TB`.
 */
export function getFlowchartDirection(code: string): FlowDirection | null {
  if (detectDiagramKind(code) !== 'flowchart') return null;
  const match = HEADER.exec(locateDiagramHeader(code).line);
  if (!match) return null;
  const direction = match[3];
  return direction === 'TD' || !direction ? 'TB' : (direction as FlowDirection);
}

/**
 * Rewrites only the direction keyword of the flowchart header and leaves
 * every other character — comments, spacing, front matter — untouched.
 * Returns the source unchanged if it is not a flowchart.
 */
export function setFlowchartDirection(
  code: string,
  direction: FlowDirection,
): string {
  if (detectDiagramKind(code) !== 'flowchart') return code;
  const { offset } = locateDiagramHeader(code);
  const rest = code.slice(offset);
  const match = HEADER.exec(rest);
  if (!match) return code;
  const [whole, keyword, gap] = match;
  return (
    code.slice(0, offset) +
    `${keyword}${gap ?? ' '}${direction}` +
    rest.slice(whole.length)
  );
}
