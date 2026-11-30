import { sanitizeSvg } from './sanitize-svg';

const wrap = (inner: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" id="d1">${inner}</svg>`;

describe('sanitizeSvg', () => {
  it('keeps ordinary diagram markup, including styles and text labels', () => {
    const svg = sanitizeSvg(
      wrap(
        `<style>#d1 .node rect{fill:#eee}</style>
         <g class="node"><rect width="80" height="30" rx="4"></rect>
         <foreignObject width="80" height="30"><div xmlns="http://www.w3.org/1999/xhtml"><span class="nodeLabel">Start</span></div></foreignObject></g>
         <path d="M0 0L10 10" marker-end="url(#arrow)"></path><text dominant-baseline="middle">Label</text>`,
      ),
    );
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('viewBox')).toBe('0 0 100 50');
    expect(svg?.querySelector('style')?.textContent).toContain('.node rect');
    expect(svg?.querySelector('rect')?.getAttribute('rx')).toBe('4');
    expect(svg?.querySelector('.nodeLabel')?.textContent).toBe('Start');
    expect(svg?.querySelector('text')?.getAttribute('dominant-baseline')).toBe(
      'middle',
    );
  });

  it('removes scripts', () => {
    const svg = sanitizeSvg(
      wrap('<script>alert(1)</script><rect width="1" height="1"/>'),
    );
    expect(svg?.querySelector('script')).toBeNull();
    expect(svg?.outerHTML).not.toContain('alert(1)');
  });

  it('removes event-handler attributes', () => {
    const svg = sanitizeSvg(
      wrap(
        '<rect width="1" height="1" onclick="alert(1)" onload="alert(2)"/><image href="x" onerror="alert(3)"/>',
      ),
    );
    expect(svg?.outerHTML).not.toMatch(/on(click|load|error)=/i);
  });

  it('removes javascript: links and hardens the rest', () => {
    const svg = sanitizeSvg(
      wrap(
        '<a href="javascript:alert(1)"><text>bad</text></a><a href="https://example.com/docs"><text>good</text></a>',
      ),
    );
    const links = [...(svg?.querySelectorAll('a') ?? [])];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      null,
      'https://example.com/docs',
    ]);
    expect(links[1].getAttribute('target')).toBe('_blank');
    expect(links[1].getAttribute('rel')).toContain('noopener');
    expect(links[1].getAttribute('rel')).toContain('noreferrer');
  });

  it('removes embedded documents and scripts hidden in HTML labels', () => {
    const svg = sanitizeSvg(
      wrap(
        `<foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml">
           <iframe src="https://evil.example"></iframe><object data="x"></object><embed src="x"/>
           <img src="x" onerror="alert(1)"/><form action="https://evil.example"><input name="q"/></form>
           <span>ok</span></div></foreignObject>`,
      ),
    );
    const html = svg?.outerHTML ?? '';
    expect(html).not.toMatch(/<iframe|<object|<embed|<form|onerror/i);
    expect(svg?.querySelector('span')?.textContent).toBe('ok');
  });

  it('returns null when there is no SVG at all', () => {
    expect(sanitizeSvg('<div>not a diagram</div>')).toBeNull();
    expect(sanitizeSvg('')).toBeNull();
  });
});
