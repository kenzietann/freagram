import { TestBed } from '@angular/core/testing';
import { I18n, LOCALE_STORAGE_KEY, msg } from './i18n.service';

describe('I18n', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  function service(): I18n {
    return TestBed.inject(I18n);
  }

  it('speaks English without a table, and fills in values', () => {
    const i18n = service();
    i18n.set('en');
    expect(i18n.t('Sign in')).toBe('Sign in');
    expect(i18n.t('Moved to {folder}', { folder: 'Runbooks' })).toBe(
      'Moved to Runbooks',
    );
    expect(i18n.t(null)).toBe('');
  });

  it('translates once the language has arrived, and remembers it', async () => {
    const i18n = service();
    i18n.set('ja');
    await i18n.load();
    expect(i18n.t('Sign in')).toBe('サインイン');
    expect(i18n.t('Moved to {folder}', { folder: 'Runbooks' })).toBe(
      'Runbooks に移動しました',
    );
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('ja');
    expect(document.documentElement.lang).toBe('ja');
  });

  it('shows English for a text it has no translation of', async () => {
    const i18n = service();
    i18n.set('es');
    await i18n.load();
    expect(i18n.t('A text nobody translated')).toBe('A text nobody translated');
  });

  it('cuts a sentence where markup goes in it', async () => {
    const i18n = service();
    i18n.set('en');
    expect(i18n.parts('Type {*} to confirm')).toEqual(['Type ', ' to confirm']);
  });

  it('starts in the language that was chosen before', () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'ko');
    expect(service().locale()).toBe('ko');
  });

  it('marks texts without changing them', () => {
    expect(msg('Undo')).toBe('Undo');
  });
});
