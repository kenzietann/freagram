import { DIAGRAM_KINDS, detectDiagramKind } from './diagram-type';
import { isWithinDiagramLimit } from './limits';
import {
  DEFAULT_DIAGRAM_CODE,
  DIAGRAM_TEMPLATES,
  findTemplate,
} from './templates';

describe('diagram templates', () => {
  it('has unique ids', () => {
    const ids = DIAGRAM_TEMPLATES.map((template) => template.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(DIAGRAM_TEMPLATES.map((template) => [template.id, template]))(
    '%s is detected as its own diagram kind',
    (_id, template) => {
      expect(detectDiagramKind(template.code)).toBe(template.kind);
      expect(template.name).toBeTruthy();
      expect(template.description).toBeTruthy();
      expect(template.title).toBeTruthy();
      expect(template.code.endsWith('\n')).toBe(true);
      expect(isWithinDiagramLimit(template.code)).toBe(true);
    },
  );

  it('offers a template for every diagram kind Mermaid renders natively', () => {
    const covered = new Set(DIAGRAM_TEMPLATES.map((template) => template.kind));
    // zenuml needs an external plugin; "unknown" is not a diagram type.
    const expected = DIAGRAM_KINDS.filter(
      (kind) => kind !== 'unknown' && kind !== 'zenuml',
    );
    expect(expected.filter((kind) => !covered.has(kind))).toEqual([]);
  });

  it('starts blank diagrams with a flowchart', () => {
    expect(detectDiagramKind(DEFAULT_DIAGRAM_CODE)).toBe('flowchart');
  });

  it('finds templates by id', () => {
    expect(findTemplate('sequence')?.kind).toBe('sequence');
    expect(findTemplate('nope')).toBeUndefined();
  });
});
