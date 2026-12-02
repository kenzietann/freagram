import { msg } from '../core/i18n/i18n.service';

/**
 * The pages of the app, numbered like the sheets of a drawing set. The number
 * is on every page, and typing it into the command palette goes there.
 */
export interface Sheet {
  number: string;
  name: string;
  url: string;
}

export const SHEETS: readonly Sheet[] = [
  { number: '01', name: msg('All diagrams'), url: '/' },
  { number: '02', name: msg('Favourites'), url: '/favorites' },
  { number: '03', name: msg('Shared with me'), url: '/shared' },
  { number: '04', name: msg('Trash'), url: '/trash' },
  { number: '05', name: msg('Connect an AI agent'), url: '/connect' },
  { number: '06', name: msg('Settings'), url: '/settings' },
  { number: '07', name: msg('User guide'), url: '/guide' },
];

/** The sheet an address belongs to (a folder is part of "All diagrams"). */
export function sheetOf(url: string): Sheet {
  const path = url.split(/[?#]/)[0];
  const longest = [...SHEETS]
    .filter((sheet) => sheet.url !== '/')
    .find((sheet) => path === sheet.url || path.startsWith(`${sheet.url}/`));
  return longest ?? SHEETS[0];
}
