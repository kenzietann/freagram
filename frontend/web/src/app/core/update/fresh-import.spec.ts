import {
  type UpdateEnvironment,
  importFresh,
  moveToNewVersion,
  newVersionToLoad,
} from './fresh-import';

function environment(
  current: string | null,
  live: string | null | Error,
): UpdateEnvironment & { reloads: Array<string | undefined> } {
  const saved = new Map<string, string>();
  const reloads: Array<string | undefined> = [];
  return {
    reloads,
    currentMain: () => current,
    liveMain: () =>
      live instanceof Error ? Promise.reject(live) : Promise.resolve(live),
    reload: (url) => reloads.push(url),
    storage: {
      getItem: (key) => saved.get(key) ?? null,
      setItem: (key, value) => void saved.set(key, value),
    },
  };
}

describe('importFresh', () => {
  it('returns what loads', async () => {
    const env = environment('main-A.js', 'main-B.js');
    await expect(importFresh(() => Promise.resolve(42), env)).resolves.toBe(42);
    expect(env.reloads).toEqual([]);
  });

  it('moves onto a new version when a part cannot be loaded', async () => {
    const env = environment('main-A.js', 'main-B.js');
    const gone = new TypeError('Failed to fetch dynamically imported module');
    const loading = importFresh(() => Promise.reject(gone), env, 10);
    // (The page would be leaving; should it stay, the error comes through.)
    await expect(loading).rejects.toBe(gone);
    expect(env.reloads).toEqual([undefined]);
  });

  it('passes the error on when the live version is this one', async () => {
    const env = environment('main-A.js', 'main-A.js');
    const offline = new TypeError('Failed to fetch');
    await expect(importFresh(() => Promise.reject(offline), env)).rejects.toBe(
      offline,
    );
    expect(env.reloads).toEqual([]);
  });

  it('passes the error on when offline', async () => {
    const env = environment('main-A.js', new TypeError('Failed to fetch'));
    const offline = new TypeError('Failed to fetch');
    await expect(importFresh(() => Promise.reject(offline), env)).rejects.toBe(
      offline,
    );
    expect(env.reloads).toEqual([]);
  });
});

describe('moveToNewVersion', () => {
  it('goes to the address it was given', async () => {
    const env = environment('main-A.js', 'main-B.js');
    await expect(moveToNewVersion('/settings/ai', env)).resolves.toBe(true);
    expect(env.reloads).toEqual(['/settings/ai']);
  });

  it('reloads once per new version, never in a loop', async () => {
    const env = environment('main-A.js', 'main-B.js');
    await moveToNewVersion(undefined, env);
    await expect(moveToNewVersion(undefined, env)).resolves.toBe(false);
    expect(env.reloads).toHaveLength(1);
  });

  it('does nothing on the development server (no versioned script)', async () => {
    await expect(
      newVersionToLoad(environment(null, 'main-B.js')),
    ).resolves.toBe(null);
  });
});
