import request from 'supertest';
import { sha256Hex } from '../src/common/crypto';
import { ApiKey, Diagram } from '../src/database/entities';
import { type KeyClient, createApiKey, keyClient } from './support/api-key';
import { type Harness, type TestUser, createHarness } from './support/harness';

const CODE = 'flowchart TD\n  Build --> Ship\n';

describe('API keys (e2e)', () => {
  let h: Harness;
  let alice: TestUser;
  let mallory: TestUser;
  let diagramId: string;

  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(() => h.close());

  beforeEach(async () => {
    await h.testApp.resetDatabase();
    alice = await h.user('Alice');
    mallory = await h.user('Mallory');
    diagramId = (
      await alice.post('/api/v1/diagrams', { title: 'Pipeline', code: CODE })
    ).body.id;
  });

  const anonymous = () => request(h.testApp.app.getHttpServer());
  const keys = () => h.testApp.dataSource.getRepository(ApiKey);
  const diagrams = () => h.testApp.dataSource.getRepository(Diagram);

  describe('creating a key', () => {
    it('returns the key once, in the documented format', async () => {
      const response = await alice
        .post('/api/v1/api-keys', {
          name: '  Release bot  ',
          scopes: ['diagrams:write', 'diagrams:read'],
        })
        .expect(201);
      expect(response.body).toEqual({
        id: expect.any(String),
        name: 'Release bot',
        prefix: expect.stringMatching(/^fg[A-Za-z0-9]{10}$/),
        scopes: ['diagrams:read', 'diagrams:write'],
        createdAt: expect.any(String),
        lastUsedAt: null,
        key: expect.stringMatching(/^fg[A-Za-z0-9]{10}_[A-Za-z0-9_-]{43}$/),
      });
      expect(response.body.key.startsWith(`${response.body.prefix}_`)).toBe(
        true,
      );
      expect(response.headers['cache-control']).toBe('no-store');
    });

    it('stores only a hash: the key cannot be recovered from the database', async () => {
      const created = (
        await alice
          .post('/api/v1/api-keys', { name: 'Bot', scopes: ['diagrams:read'] })
          .expect(201)
      ).body;
      const secret = created.key.split('_').slice(1).join('_');

      const rows = await h.testApp.dataSource.query(
        'SELECT * FROM api_keys WHERE id = $1',
        [created.id],
      );
      expect(rows).toHaveLength(1);
      expect(JSON.stringify(rows)).not.toContain(secret);
      expect(rows[0].key_hash).toBe(sha256Hex(created.key));
      expect(rows[0].prefix).toBe(created.prefix);
    });

    it('never shows the key again', async () => {
      const created = (
        await alice
          .post('/api/v1/api-keys', { name: 'Bot', scopes: ['diagrams:read'] })
          .expect(201)
      ).body;
      const listed = (await alice.get('/api/v1/api-keys').expect(200)).body;
      expect(listed).toEqual([
        {
          id: created.id,
          name: 'Bot',
          prefix: created.prefix,
          scopes: ['diagrams:read'],
          createdAt: created.createdAt,
          lastUsedAt: null,
        },
      ]);
      expect(JSON.stringify(listed)).not.toContain(created.key);
    });

    it.each([
      ['no name', { scopes: ['diagrams:read'] }],
      ['an empty name', { name: '   ', scopes: ['diagrams:read'] }],
      [
        'a name that is too long',
        { name: 'x'.repeat(101), scopes: ['diagrams:read'] },
      ],
      ['no scopes', { name: 'Bot' }],
      ['an empty list of scopes', { name: 'Bot', scopes: [] }],
      ['an unknown scope', { name: 'Bot', scopes: ['diagrams:read', 'admin'] }],
      [
        'a repeated scope',
        { name: 'Bot', scopes: ['diagrams:read', 'diagrams:read'] },
      ],
      ['scopes that are not a list', { name: 'Bot', scopes: 'diagrams:read' }],
      [
        'an unknown field',
        { name: 'Bot', scopes: ['diagrams:read'], userId: 'x' },
      ],
    ])('rejects %s', async (_label, body) => {
      await alice.post('/api/v1/api-keys', body).expect(400);
      expect(await keys().count()).toBe(0);
    });

    it("lists each person's own keys only, newest first", async () => {
      await createApiKey(h.testApp, alice, ['diagrams:read'], 'First');
      await createApiKey(h.testApp, alice, ['diagrams:read'], 'Second');
      await createApiKey(h.testApp, mallory, ['diagrams:read'], 'Hers');

      const listed = (await alice.get('/api/v1/api-keys').expect(200)).body;
      expect(listed.map((key: { name: string }) => key.name)).toEqual([
        'Second',
        'First',
      ]);
    });
  });

  describe('authenticating with a key', () => {
    let key: KeyClient;
    beforeEach(async () => {
      key = await createApiKey(h.testApp, alice);
    });

    it('acts as the person who owns it', async () => {
      const list = (await key.get('/api/v1/diagrams').expect(200)).body;
      expect(list.items.map((item: { id: string }) => item.id)).toEqual([
        diagramId,
      ]);

      const me = (await key.get('/api/v1/me').expect(200)).body;
      expect(me.user).toMatchObject({ id: alice.id, name: 'Alice' });
      expect(me.auth).toEqual({
        kind: 'apiKey',
        keyName: 'Test agent',
        scopes: ['diagrams:read', 'diagrams:share', 'diagrams:write'],
      });
    });

    it('needs no cookies and no CSRF token', async () => {
      const created = await key
        .post('/api/v1/diagrams', { title: 'From an agent', code: CODE })
        .expect(201);
      expect(created.headers['set-cookie']).toBeUndefined();
      expect(created.body).toMatchObject({
        title: 'From an agent',
        ownerId: alice.id,
        role: 'owner',
      });
    });

    it('records when it was last used', async () => {
      await key.get('/api/v1/diagrams').expect(200);
      const [listed] = (await alice.get('/api/v1/api-keys')).body;
      expect(listed.lastUsedAt).toEqual(expect.any(String));
      expect(Date.now() - new Date(listed.lastUsedAt).getTime()).toBeLessThan(
        60_000,
      );
    });

    it('signs its changes in the version history', async () => {
      await key
        .patch(`/api/v1/diagrams/${diagramId}`, {
          code: 'flowchart TD\n  Build --> Test --> Ship\n',
          version: 1,
        })
        .expect(200);
      await key
        .patch(`/api/v1/diagrams/${diagramId}`, {
          code: 'flowchart TD\n  Build --> Test --> Review --> Ship\n',
          version: 2,
        })
        .expect(200);

      const history = (
        await alice.get(`/api/v1/diagrams/${diagramId}/versions`).expect(200)
      ).body;
      // Every change made with a key is a version of its own.
      expect(
        history.items.map(
          (item: { authorName: string; via: string; version: number }) => [
            item.version,
            item.authorName,
            item.via,
          ],
        ),
      ).toEqual([
        [3, 'Test agent (API)', 'api'],
        [2, 'Test agent (API)', 'api'],
        [1, 'Alice', 'web'],
      ]);
    });

    it.each([
      ['a made-up key', `fgAAAAAAAAAA_${'A'.repeat(43)}`],
      ['something that is not a key', 'not-a-key'],
      ['an empty token', ''],
      ['a session-like token', 'eyJhbGciOiJIUzI1NiJ9.e30.x'],
    ])('rejects %s', async (_label, token) => {
      const response = await anonymous()
        .get('/api/v1/diagrams')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
      expect(response.body.code).toBe('invalid_api_key');
    });

    it('rejects the right prefix with the wrong secret', async () => {
      const forged = `${key.prefix}_${'A'.repeat(43)}`;
      const response = await keyClient(h.testApp, forged)
        .get('/api/v1/diagrams')
        .expect(401);
      expect(response.body.code).toBe('invalid_api_key');
    });

    it('is judged by the key alone, even if valid cookies come along', async () => {
      const response = await alice
        .get('/api/v1/diagrams')
        .set('Authorization', 'Bearer not-a-key')
        .expect(401);
      expect(response.body.code).toBe('invalid_api_key');
    });

    it('ignores authorization schemes it does not know', async () => {
      const response = await anonymous()
        .get('/api/v1/diagrams')
        .set(
          'Authorization',
          `Basic ${Buffer.from(key.key).toString('base64')}`,
        )
        .expect(401);
      expect(response.body.code).toBe('unauthenticated');
    });

    it('is not accepted anywhere but the Authorization header', async () => {
      await anonymous()
        .get(`/api/v1/diagrams?api_key=${key.key}&key=${key.key}`)
        .expect(401);
      await anonymous()
        .get('/api/v1/diagrams')
        .set('X-Api-Key', key.key)
        .expect(401);
      await anonymous()
        .get('/api/v1/diagrams')
        .set('Cookie', `fg_access=${key.key}`)
        .expect(401);
    });

    it('never echoes the key back in an error', async () => {
      const forged = `${key.prefix}_${'B'.repeat(43)}`;
      const response = await keyClient(h.testApp, forged).get(
        '/api/v1/diagrams',
      );
      expect(JSON.stringify(response.body)).not.toContain(forged);
      expect(JSON.stringify(response.headers)).not.toContain(forged);
    });
  });

  describe('scopes', () => {
    it('lets a read-only key read, and nothing else', async () => {
      const reader = await createApiKey(h.testApp, alice, ['diagrams:read']);
      await reader.get('/api/v1/diagrams').expect(200);
      await reader.get(`/api/v1/diagrams/${diagramId}`).expect(200);
      await reader.get(`/api/v1/diagrams/${diagramId}/versions`).expect(200);
      await reader.get('/api/v1/folders').expect(200);

      const attempts: Array<[string, () => request.Test]> = [
        ['create', () => reader.post('/api/v1/diagrams', { title: 'x' })],
        [
          'edit',
          () => reader.patch(`/api/v1/diagrams/${diagramId}`, { title: 'x' }),
        ],
        [
          'move',
          () =>
            reader.post(`/api/v1/diagrams/${diagramId}/move`, {
              folderId: null,
            }),
        ],
        [
          'duplicate',
          () => reader.post(`/api/v1/diagrams/${diagramId}/duplicate`),
        ],
        ['trash', () => reader.delete(`/api/v1/diagrams/${diagramId}`)],
        ['empty the trash', () => reader.delete('/api/v1/trash')],
        [
          'create a folder',
          () => reader.post('/api/v1/folders', { name: 'x' }),
        ],
        [
          'create a link',
          () =>
            reader.post(`/api/v1/diagrams/${diagramId}/share-links`, {
              role: 'viewer',
            }),
        ],
        [
          'invite',
          () =>
            reader.post(`/api/v1/diagrams/${diagramId}/collaborators`, {
              email: 'a@example.com',
              role: 'viewer',
            }),
        ],
      ];
      for (const [label, attempt] of attempts) {
        const response = await attempt();
        expect([label, response.status]).toEqual([label, 403]);
        expect(response.body).toMatchObject({
          code: 'insufficient_scope',
          requiredScope:
            label === 'create a link' || label === 'invite'
              ? 'diagrams:share'
              : 'diagrams:write',
        });
      }
      expect(await diagrams().count()).toBe(1);
      expect((await diagrams().findOneByOrFail({ id: diagramId })).title).toBe(
        'Pipeline',
      );
    });

    it('lets only a key with the share scope show a diagram to others', async () => {
      const writer = await createApiKey(h.testApp, alice, [
        'diagrams:read',
        'diagrams:write',
      ]);
      const refused = [
        await writer.post(`/api/v1/diagrams/${diagramId}/share-links`, {
          role: 'viewer',
        }),
        await writer.post(`/api/v1/diagrams/${diagramId}/collaborators`, {
          email: 'someone@example.com',
          role: 'editor',
        }),
      ];
      for (const response of refused) {
        expect(response.status).toBe(403);
        expect(response.body).toMatchObject({
          code: 'insufficient_scope',
          requiredScope: 'diagrams:share',
        });
      }
      expect(
        (await alice.get(`/api/v1/diagrams/${diagramId}/sharing`)).body.links,
      ).toEqual([]);

      const sharer = await createApiKey(h.testApp, alice, [
        'diagrams:read',
        'diagrams:share',
      ]);
      await sharer
        .post(`/api/v1/diagrams/${diagramId}/share-links`, { role: 'viewer' })
        .expect(201);
    });

    it('stops working when the password is changed', async () => {
      const key = await createApiKey(h.testApp, alice);
      // A first password (for someone who signed up with Google) keeps them.
      await alice
        .post('/api/auth/password/change', {
          newPassword: 'the first password',
        })
        .expect(204);
      await key.get('/api/v1/me').expect(200);

      await alice
        .post('/api/auth/password/change', {
          currentPassword: 'the first password',
          newPassword: 'the second password',
        })
        .expect(204);
      const refused = await key.get('/api/v1/me').expect(401);
      expect(refused.body.code).toBe('invalid_api_key');
    });

    it('gives a key that may change diagrams the right to read them', async () => {
      // Every change answers with the diagram: a write-only key would read
      // what it writes to anyway, so it says so.
      const response = await alice
        .post('/api/v1/api-keys', {
          name: 'Writer',
          scopes: ['diagrams:write'],
        })
        .expect(201);
      expect(response.body.scopes).toEqual(['diagrams:read', 'diagrams:write']);
      const sharer = await alice
        .post('/api/v1/api-keys', {
          name: 'Sharer',
          scopes: ['diagrams:share'],
        })
        .expect(201);
      expect(sharer.body.scopes).toEqual(['diagrams:read', 'diagrams:share']);
    });

    it('shows share-link tokens and addresses only to a key that may share', async () => {
      await alice
        .post(`/api/v1/diagrams/${diagramId}/share-links`, { role: 'editor' })
        .expect(201);
      const reader = await createApiKey(h.testApp, alice, [
        'diagrams:read',
        'diagrams:write',
      ]);
      for (const path of ['sharing', 'share-links']) {
        const response = await reader
          .get(`/api/v1/diagrams/${diagramId}/${path}`)
          .expect(403);
        expect(response.body.requiredScope).toBe('diagrams:share');
      }
      // Asking who the key belongs to needs no scope at all.
      await reader.get('/api/v1/me').expect(200);
    });

    it("does not widen what the key's owner may do", async () => {
      // Mallory's full-access key is still Mallory.
      const hers = await createApiKey(h.testApp, mallory);
      const read = await hers.get(`/api/v1/diagrams/${diagramId}`).expect(404);
      expect(read.body.code).toBe('diagram_not_found');
      await hers
        .patch(`/api/v1/diagrams/${diagramId}`, { title: 'Pwned' })
        .expect(404);
      await hers.delete(`/api/v1/diagrams/${diagramId}`).expect(404);
      await hers.get(`/api/v1/diagrams/${diagramId}/versions`).expect(404);
      await hers.get(`/api/v1/diagrams/${diagramId}/sharing`).expect(404);
      expect((await hers.get('/api/v1/diagrams')).body.total).toBe(0);

      // A viewer's write key cannot write to what they may only view.
      const bob = await h.user('Bob');
      await alice
        .post(`/api/v1/diagrams/${diagramId}/collaborators`, {
          email: bob.email,
          role: 'viewer',
        })
        .expect(201);
      const his = await createApiKey(h.testApp, bob);
      expect(
        (await his.get(`/api/v1/diagrams/${diagramId}`).expect(200)).body.role,
      ).toBe('viewer');
      const denied = await his
        .patch(`/api/v1/diagrams/${diagramId}`, { title: 'Pwned' })
        .expect(403);
      expect(denied.body.code).toBe('insufficient_access');
      expect((await diagrams().findOneByOrFail({ id: diagramId })).title).toBe(
        'Pipeline',
      );
    });
  });

  describe('what a key can never do', () => {
    let key: KeyClient;
    beforeEach(async () => {
      key = await createApiKey(h.testApp, alice);
    });

    it.each([
      ['list keys', 'get', '/api/v1/api-keys', undefined],
      [
        'create another key',
        'post',
        '/api/v1/api-keys',
        { name: 'Child', scopes: ['diagrams:read'] },
      ],
      ['revoke a key', 'delete', '/api/v1/api-keys/:keyId', undefined],
      ['rename the account', 'patch', '/api/v1/me', { name: 'Hacked' }],
      ['delete the account', 'delete', '/api/v1/me', undefined],
      [
        'disconnect a sign-in provider',
        'delete',
        '/api/v1/me/accounts/google',
        undefined,
      ],
      ['sign out', 'post', '/api/auth/logout', undefined],
      ['renew a session', 'post', '/api/auth/refresh', undefined],
    ] as const)('%s', async (_label, method, route, body) => {
      const path = route.replace(':keyId', key.id);
      const response =
        method === 'get' || method === 'delete'
          ? await key[method](path)
          : await key[method](path, body);
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('session_required');

      expect(await keys().count()).toBe(1);
      expect((await alice.get('/api/v1/me').expect(200)).body.user.name).toBe(
        'Alice',
      );
    });
  });

  describe('revoking a key', () => {
    it('stops it working at once', async () => {
      const key = await createApiKey(h.testApp, alice);
      await key.get('/api/v1/diagrams').expect(200);

      await alice.delete(`/api/v1/api-keys/${key.id}`).expect(204);

      const response = await key.get('/api/v1/diagrams').expect(401);
      expect(response.body.code).toBe('invalid_api_key');
      expect((await alice.get('/api/v1/api-keys')).body).toEqual([]);
      // Revoked is final.
      await alice.delete(`/api/v1/api-keys/${key.id}`).expect(404);
      // The record stays (with the time it was revoked), the secret does not.
      const row = await keys().findOneByOrFail({ id: key.id });
      expect(row.revokedAt).toBeInstanceOf(Date);
    });

    it("cannot be done to somebody else's key", async () => {
      const key = await createApiKey(h.testApp, alice);
      const response = await mallory
        .delete(`/api/v1/api-keys/${key.id}`)
        .expect(404);
      expect(response.body.code).toBe('api_key_not_found');
      await key.get('/api/v1/diagrams').expect(200);
    });

    it('happens to every key when the account is deleted', async () => {
      const key = await createApiKey(h.testApp, alice);
      await alice.delete('/api/v1/me').expect(204);
      await key.get('/api/v1/diagrams').expect(401);
      expect(await keys().count()).toBe(0);
    });
  });

  describe('anonymous visitors', () => {
    it.each([
      ['get', '/api/v1/api-keys'],
      ['post', '/api/v1/api-keys'],
      ['delete', '/api/v1/api-keys/0b5a4c8e-2f0b-4d67-9f43-0b8f3c1a2d11'],
    ] as const)('%s %s requires authentication', async (method, path) => {
      const response = await anonymous()[method](path);
      expect(response.status).toBe(401);
      expect(response.body.code).toBe('unauthenticated');
    });
  });
});

describe('Rate limits per API key (e2e)', () => {
  let h: Harness;
  const LIMIT = 8;
  let address = 0;

  beforeAll(async () => {
    // One proxy hop is trusted, so each request can come from "its own"
    // address: the per-address limit never triggers and what is measured is
    // the per-key one.
    h = await createHarness({
      RATE_LIMIT_PER_MINUTE: String(LIMIT),
      TRUST_PROXY_HOPS: '1',
    });
  });
  afterAll(() => h.close());

  const elsewhere = () =>
    `10.1.${Math.floor(++address / 250)}.${address % 250}`;

  it('gives each key its own budget, wherever the requests come from', async () => {
    const alice = await h.user('Alice');
    const first = await createApiKey(
      h.testApp,
      alice,
      ['diagrams:read'],
      'One',
    );
    const second = await createApiKey(
      h.testApp,
      alice,
      ['diagrams:read'],
      'Two',
    );

    for (let index = 0; index < LIMIT; index++) {
      await first
        .get('/api/v1/diagrams')
        .set('X-Forwarded-For', elsewhere())
        .expect(200);
    }
    const blocked = await first
      .get('/api/v1/diagrams')
      .set('X-Forwarded-For', elsewhere())
      .expect(429);
    expect(blocked.body.code).toBe('rate_limited');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);

    // Another key of the same person is not affected.
    await second
      .get('/api/v1/diagrams')
      .set('X-Forwarded-For', elsewhere())
      .expect(200);
  });
});
