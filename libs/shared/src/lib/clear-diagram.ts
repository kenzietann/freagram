/**
 * What is left of a diagram when everything in it is cleared away: its
 * settings (front matter, `%%{init}%%` directives) and the line that says what
 * kind of diagram it is. Nodes, edges, labels and hand-made moves all go.
 */
export function clearedDiagramCode(code: string): string {
  const lines = code.replace(/\r\n?/g, '\n').split('\n');
  const kept: string[] = [];
  let i = 0;

  // Front matter: a block between two `---` lines at the very top.
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex(
      (line, index) => index > 0 && line.trim() === '---',
    );
    if (end > 0) {
      kept.push(...lines.slice(0, end + 1));
      i = end + 1;
    }
  }

  for (; i < lines.length; i++) {
    const line = lines[i];
    const text = line.trim();
    if (!text) continue;
    // A directive stays; any other comment is part of the content.
    if (text.startsWith('%%{')) {
      kept.push(line);
      continue;
    }
    if (text.startsWith('%%')) continue;
    // The first line that says something names the diagram type. Anything
    // after it on the same line (`graph TD; A-->B`) is content.
    kept.push(line.replace(/;.*$/, '').trimEnd());
    break;
  }

  return kept.length ? `${kept.join('\n')}\n` : '';
}
