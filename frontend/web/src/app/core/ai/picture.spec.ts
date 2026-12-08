import { PICTURE_SIDE, firstPicture, fitWithin } from './picture';

describe('fitWithin', () => {
  it('shrinks a large photo so its longest side fits', () => {
    expect(fitWithin(4032, 3024)).toEqual({
      width: PICTURE_SIDE,
      height: 1176,
    });
    expect(fitWithin(1000, 3000)).toEqual({ width: 523, height: PICTURE_SIDE });
  });

  it('leaves a small picture as it is', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe('firstPicture', () => {
  const item = (kind: string, type: string, file: File | null = null) => ({
    kind,
    type,
    getAsFile: () => file,
  });

  it('finds a pasted picture among the text', () => {
    const photo = new File(['x'], 'board.png', { type: 'image/png' });
    expect(
      firstPicture([
        item('string', 'text/plain'),
        item('file', 'application/pdf', new File(['x'], 'a.pdf')),
        item('file', 'image/png', photo),
      ]),
    ).toBe(photo);
  });

  it('finds nothing when only text was pasted', () => {
    expect(firstPicture([item('string', 'text/plain')])).toBeNull();
  });
});
