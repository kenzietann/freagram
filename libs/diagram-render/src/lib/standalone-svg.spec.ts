import {
  exportFileName,
  standaloneSvg,
  withoutRemoteContent,
} from './standalone-svg';

function drawing(viewBox: string | null = '10 20 300 150') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  if (viewBox) svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('width', '300');
  svg.setAttribute('height', '150');
  svg.style.maxWidth = 'none';
  svg.style.display = 'block';
  svg.innerHTML =
    '<style>.node rect{fill:#eee}</style><g class="node"><rect width="80" height="30"></rect><text>Start</text></g>';
  return { svg: svg as SVGSVGElement, width: 300, height: 150 };
}

const parse = (markup: string) =>
  new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;

describe('standaloneSvg', () => {
  it('produces a self-contained document with explicit size and namespaces', () => {
    const result = standaloneSvg(drawing(), { background: null });
    const svg = parse(result.markup);
    expect(svg.tagName).toBe('svg');
    expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg');
    // A 16 px margin on every side.
    expect(result.width).toBe(332);
    expect(result.height).toBe(182);
    expect(svg.getAttribute('viewBox')).toBe('-6 4 332 182');
    expect(svg.getAttribute('width')).toBe('332');
    expect(svg.getAttribute('height')).toBe('182');
    // Sizing that only made sense on the canvas is gone.
    expect(svg.getAttribute('style') ?? '').not.toContain('max-width');
    expect(svg.querySelector('text')?.textContent).toBe('Start');
  });

  it('leaves the on-screen drawing untouched', () => {
    const source = drawing();
    const before = source.svg.outerHTML;
    standaloneSvg(source, { background: '#ffffff', fontCss: '@font-face{}' });
    expect(source.svg.outerHTML).toBe(before);
  });

  it('is transparent unless a background is asked for', () => {
    const transparent = parse(
      standaloneSvg(drawing(), { background: null }).markup,
    );
    expect(transparent.querySelector(':scope > rect')).toBeNull();

    const solid = parse(
      standaloneSvg(drawing(), { background: '#0b1b33' }).markup,
    );
    const rect = solid.querySelector(':scope > rect');
    // Behind everything, covering the whole picture including the margin.
    expect(solid.firstElementChild).toBe(rect);
    expect(rect?.getAttribute('fill')).toBe('#0b1b33');
    expect(
      ['x', 'y', 'width', 'height'].map((name) => rect?.getAttribute(name)),
    ).toEqual(['-6', '4', '332', '182']);
  });

  it('embeds the font rules ahead of everything else', () => {
    const css =
      '@font-face{font-family:"Plus Jakarta Sans Variable";src:url(data:font/woff2;base64,AAAA)}';
    const svg = parse(
      standaloneSvg(drawing(), { background: '#fff', fontCss: css }).markup,
    );
    expect(svg.firstElementChild?.tagName).toBe('style');
    expect(svg.firstElementChild?.textContent).toBe(css);
    expect(svg.children[1].tagName).toBe('rect');
  });

  it('honours a custom margin and copes with a missing viewBox', () => {
    const result = standaloneSvg(drawing(null), {
      background: null,
      padding: 0,
    });
    expect(parse(result.markup).getAttribute('viewBox')).toBe('0 0 300 150');
    expect([result.width, result.height]).toEqual([300, 150]);
  });
});

describe('exportFileName', () => {
  it.each([
    ['Checkout flow', 'svg', 'checkout-flow.svg'],
    ['  Q3 / Roadmap: v2  ', 'png', 'q3-roadmap-v2.png'],
    ['Übersicht für Café', 'pdf', 'ubersicht-fur-cafe.pdf'],
    ['设计图', 'svg', '设计图.svg'],
    ['../../etc/passwd', 'svg', 'etc-passwd.svg'],
    ['', 'png', 'diagram.png'],
    ['???', 'png', 'diagram.png'],
  ])('%j -> %s', (title, extension, expected) => {
    expect(exportFileName(title, extension)).toBe(expected);
  });

  it('keeps names to a sensible length', () => {
    expect(exportFileName('a'.repeat(300), 'svg')).toHaveLength(84);
  });
});

describe('withoutRemoteContent', () => {
  it('takes out what would load from another site, and keeps the rest', () => {
    const source = drawing();
    source.svg.innerHTML = [
      '<style>@import url(https://evil.example/a.css); .a{background:url("https://evil.example/b.png")} @font-face{src:url("data:font/woff2;base64,AAAA")}</style>',
      '<image href="https://evil.example/beacon.png"></image>',
      '<image href="data:image/png;base64,AAAA"></image>',
      '<use href="https://evil.example/s.svg#x"></use>',
      '<use href="#local"></use>',
      '<g style="fill:url(//evil.example/p.png)"></g>',
      '<foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><img src="https://evil.example/beacon.png"/>label</div></foreignObject>',
      '<a href="https://example.com/docs"><text>Docs</text></a>',
    ].join('');
    const markup = standaloneSvg(source, { background: null }).markup;
    expect(markup).not.toContain('evil.example');
    expect(markup).toContain('data:image/png;base64,AAAA');
    expect(markup).toContain('data:font/woff2;base64,AAAA');
    expect(markup).toContain('href="#local"');
    expect(markup).toContain('label');
    // A link loads nothing until it is clicked: it stays.
    expect(markup).toContain('https://example.com/docs');
  });

  it('works on an element directly', () => {
    const svg = drawing().svg;
    svg.innerHTML = '<image href="https://evil.example/x.png"></image>';
    withoutRemoteContent(svg);
    expect(svg.querySelector('image')).toBeNull();
  });
});
