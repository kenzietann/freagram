import { CompletionContext } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import { mermaidCompletions } from './mermaid-completions';

/** Completions offered with the caret at the `|` marker. */
function complete(text: string, explicit = false) {
  const position = text.indexOf('|');
  const doc = text.replace('|', '');
  const state = EditorState.create({ doc });
  const result = mermaidCompletions(
    new CompletionContext(state, position, explicit),
  );
  return {
    labels: result?.options.map((option) => option.label) ?? null,
    from: result?.from,
    result,
  };
}

describe('mermaidCompletions', () => {
  it('offers the diagram types in an empty document', () => {
    const { labels, from } = complete('|', true);
    expect(labels).toContain('flowchart TD');
    expect(labels).toContain('sequenceDiagram');
    expect(labels).toContain('erDiagram');
    expect(from).toBe(0);
  });

  it('offers the diagram types while the header is being typed', () => {
    const { labels, from } = complete('seq|');
    expect(labels).toContain('sequenceDiagram');
    expect(from).toBe(0);
  });

  it('offers flowchart constructs inside a flowchart', () => {
    const { labels } = complete('flowchart TD\n  A --> B\n  sub|');
    expect(labels).toContain('subgraph');
    expect(labels).toContain('classDef');
    expect(labels).not.toContain('participant');
  });

  it('offers sequence constructs inside a sequence diagram', () => {
    const { labels } = complete('sequenceDiagram\n  par|');
    expect(labels).toContain('participant');
    expect(labels).toContain('loop');
    expect(labels).toContain('note over');
    expect(labels).not.toContain('subgraph');
  });

  it('suggests names already used in the document', () => {
    const { labels } = complete('flowchart TD\n  checkout --> payment\n  pay|');
    expect(labels).toContain('payment');
    expect(labels).toContain('checkout');
    // Not the word being typed, and not keywords.
    expect(labels).not.toContain('pay');
    expect(labels).not.toContain('flowchart');
  });

  it('stays quiet until something is typed, unless asked', () => {
    expect(complete('flowchart TD\n  |').labels).toBeNull();
    expect(complete('flowchart TD\n  |', true).labels).toContain('subgraph');
  });

  it('looks past front matter and comments to find the diagram type', () => {
    const { labels } = complete(
      '---\ntitle: x\n---\n%% note\nerDiagram\n  ent|',
    );
    expect(labels).toContain('entity');
    expect(labels).toContain('one to many');
  });

  it('does not offer diagram types in the middle of a line', () => {
    expect(complete('hello wor|').labels).toBeNull();
  });
});
