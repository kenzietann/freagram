import { DIAGRAM_KINDS, detectDiagramKind } from './diagram-type';
import { isWithinDiagramLimit } from './limits';
import {
  DEFAULT_DIAGRAM_CODE,
  DIAGRAM_TEMPLATES,
  findTemplate,
  localizeCode,
  localizeTemplate,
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

  it('writes a template in another language, leaving ids and syntax alone', () => {
    const words: Record<string, string> = {
      Done: '完了',
      'Signed in?': 'サインイン済み？',
      Yes: 'はい',
      'Request flow': 'リクエストの流れ',
    };
    const flowchart = findTemplate('flowchart');
    if (!flowchart) throw new Error('no flowchart template');
    const { title, code } = localizeTemplate(
      flowchart,
      (text) => words[text] ?? text,
    );
    expect(title).toBe('リクエストの流れ');
    expect(code).toContain('done([完了])');
    expect(code).toContain('auth{サインイン済み？}');
    expect(code).toContain('auth -- はい -->');
    expect(code).toContain('auth -- No -->');
  });

  it('never lets a translation bring in syntax', () => {
    expect(localizeCode('A[Done]', ['Done'], () => 'x]; y["z')).toBe('A[x yz]');
    expect(localizeCode('Doner[Done]', ['Done'], () => 'ok')).toBe('Doner[ok]');
    expect(localizeCode('A[Done]', ['Done'], () => '  ')).toBe('A[Done]');
  });

  it('every phrase is in its template', () => {
    for (const template of DIAGRAM_TEMPLATES) {
      for (const phrase of template.phrases ?? []) {
        expect([template.id, template.code.includes(phrase)]).toEqual([
          template.id,
          true,
        ]);
      }
    }
  });
});
