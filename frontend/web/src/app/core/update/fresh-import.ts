/**
 * After a deploy, a page that was opened before it still asks for the old
 * build's files when it loads a part of the app on demand (a page, the
 * assistant, the renderer, a translation). Those files are gone, so the
 * download fails although nothing is wrong with the connection.
 *
 * `importFresh` loads such a part; if that fails and a newer version of the
 * app is live, it reloads the page once, onto the new version (the editor
 * still asks first when edits have not been saved). Otherwise the error is
 * passed on, as before.
 */

/** Once per new version, so a version that cannot load is not reloaded forever. */
const RELOADED_KEY = 'freagram.reloadedFor';

export interface UpdateEnvironment {
  /** The page's main script, as the page was loaded. */
  currentMain(): string | null;
  /** The main script of the version that is live now. */
  liveMain(): Promise<string | null>;
  /** Goes to an address (or reloads, without one) on the live version. */
  reload(url?: string): void;
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
}

const MAIN_SCRIPT = /main-[A-Za-z0-9_-]+\.js/;

export const browserEnvironment: UpdateEnvironment = {
  currentMain: () => {
    const script = document.querySelector<HTMLScriptElement>(
      'script[src*="main-"]',
    );
    return script?.src.match(MAIN_SCRIPT)?.[0] ?? null;
  },
  liveMain: async () => {
    const response = await fetch('/', {
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (!response.ok) return null;
    return (await response.text()).match(MAIN_SCRIPT)?.[0] ?? null;
  },
  reload: (url) => {
    if (url) location.assign(url);
    else location.reload();
  },
  storage: (() => {
    try {
      return sessionStorage;
    } catch {
      return null;
    }
  })(),
};

/**
 * Whether a newer version of the app is live than the one on this page, and
 * this page has not already been reloaded for it.
 */
export async function newVersionToLoad(
  env: UpdateEnvironment = browserEnvironment,
): Promise<string | null> {
  const current = env.currentMain();
  // (The development server has no versions to compare.)
  if (!current) return null;
  let live: string | null;
  try {
    live = await env.liveMain();
  } catch {
    // Offline: the old version is all there is.
    return null;
  }
  if (!live || live === current) return null;
  if (env.storage?.getItem(RELOADED_KEY) === live) return null;
  return live;
}

/**
 * Moves the page onto the newer version, if there is one. Resolves to whether
 * it did (the page is then leaving, or asking whether to leave).
 */
export async function moveToNewVersion(
  url?: string,
  env: UpdateEnvironment = browserEnvironment,
): Promise<boolean> {
  const live = await newVersionToLoad(env);
  if (!live) return false;
  env.storage?.setItem(RELOADED_KEY, live);
  env.reload(url);
  return true;
}

/**
 * Loads a part of the app; if its file is gone because a new version was
 * deployed, moves the page onto that version. The returned promise then waits
 * for the page to leave; should it stay (someone chose to keep unsaved edits),
 * it rejects with the original error after a while, as it does at once when
 * there is no new version.
 */
export async function importFresh<T>(
  load: () => Promise<T>,
  env: UpdateEnvironment = browserEnvironment,
  stayingAfterMs = 5000,
): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (await moveToNewVersion(undefined, env)) {
      return new Promise<T>((_, reject) =>
        setTimeout(() => reject(error), stayingAfterMs),
      );
    }
    throw error;
  }
}
