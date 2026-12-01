import { TestBed } from '@angular/core/testing';
import { Avatar, initialsOf } from './avatar';

describe('initialsOf', () => {
  it.each([
    ['Ada Lovelace', 'AL'],
    ['ada', 'A'],
    ['  Grace   Brewster  Hopper ', 'GH'],
    ['', '?'],
    ['élodie durand', 'ÉD'],
  ])('%j -> %s', (name, expected) => {
    expect(initialsOf(name)).toBe(expected);
  });
});

describe('Avatar', () => {
  it('shows initials when there is no image', async () => {
    const fixture = TestBed.createComponent(Avatar);
    fixture.componentRef.setInput('name', 'Ada Lovelace');
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('img')).toBeNull();
    expect(element.querySelector('span')?.getAttribute('data-initials')).toBe(
      'AL',
    );
    expect(element.getAttribute('aria-hidden')).toBe('true');
  });

  it('falls back to initials when the image fails to load', async () => {
    const fixture = TestBed.createComponent(Avatar);
    fixture.componentRef.setInput('name', 'Ada Lovelace');
    fixture.componentRef.setInput('src', 'https://img.example/missing.png');
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const image = element.querySelector('img');
    expect(image).not.toBeNull();
    // Never leak the page URL to the avatar host.
    expect(image?.getAttribute('referrerpolicy')).toBe('no-referrer');

    image?.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(element.querySelector('img')).toBeNull();
    expect(element.querySelector('span')?.getAttribute('data-initials')).toBe(
      'AL',
    );
  });
});
