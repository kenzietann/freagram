import { SHEETS, sheetOf } from './sheets';

describe('the sheets of the app', () => {
  it('number every page once', () => {
    const numbers = SHEETS.map((sheet) => sheet.number);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(numbers).toEqual([...numbers].sort());
  });

  it('know which sheet an address is on', () => {
    expect(sheetOf('/').number).toBe('01');
    expect(sheetOf('/favorites').name).toBe('Favourites');
    expect(sheetOf('/trash?x=1').number).toBe('04');
    expect(sheetOf('/settings/api-keys').name).toBe('Settings');
    // A folder is part of "All diagrams".
    expect(sheetOf('/folder/f1').number).toBe('01');
  });
});
