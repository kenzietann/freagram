import { COLLAB_CLOSE } from '@freagram/shared';
import request from 'supertest';
import { Diagram, Folder } from '../src/database/entities';
import {
  LiveClient,
  browserHeaders,
  knock,
  liveUrl,
  waitFor,
} from './support/collab';
import { type Harness, type TestUser, createHarness } from './support/harness';

/**
 * The central security property of the product: one user's diagrams and
 * folders are invisible and untouchable to every other user.
 *
 * Alice owns the data; Mallory is another, legitimately signed-in user.
 * (Sharing — the only sanctioned way across this boundary — is covered by its
 * own suite.)
 *
 * Every door to a diagram is tried: the REST API (which is also what the web
 * app uses) and the live WebSocket connection here; API keys and the MCP
 * server in api-keys.e2e-spec.ts and mcp.e2e-spec.ts.
 */
describe('Isolation between users (e2e)', () => {
  let h: Harness;
  let alice: TestUser;
  let mallory: TestUser;
  let diagramId: string;
  let folderId: string;
  const SECRET = 'flowchart TD\n  Plan["acquisition of Initech"] --> Sign\n';

  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(() => h.close());

  beforeEach(async () => {
    await h.testApp.resetDatabase();
    alice = await h.user('Alice');
    mallory = await h.user('Mallory');
    folderId = (await alice.post('/api/v1/folders', { name: 'Board' })).body.id;
    diagramId = (
      await alice.post('/api/v1/diagrams', {
        title: 'Confidential roadmap',
        code: SECRET,
        folderId,
      })
    ).body.id;
  });

  const diagrams = () => h.testApp.dataSource.getRepository(Diagram);
  const folders = () => h.testApp.dataSource.getRepository(Folder);

  async function expectUntouched() {
    const diagram = await diagrams().findOneOrFail({
      where: { id: diagramId },
      withDeleted: true,
    });
    expect(diagram).toMatchObject({
      ownerId: alice.id,
      title: 'Confidential roadmap',
      code: SECRET,
      folderId,
      version: 1,
      isFavorite: false,
      deletedAt: null,
    });
  }

  describe("another user's diagram", () => {
    it('cannot be read: it looks like it does not exist', async () => {
      const response = await mallory
        .get(`/api/v1/diagrams/${diagramId}`)
        .expect(404);
      expect(response.body.code).toBe('diagram_not_found');
      expect(JSON.stringify(response.body)).not.toContain('Initech');

      // Exactly the same answer as for an id that really does not exist.
      const missing = await mallory
        .get('/api/v1/diagrams/0b5a4c8e-2f0b-4d67-9f43-0b8f3c1a2d11')
        .expect(404);
      expect(missing.body).toEqual(response.body);
    });

    it('never appears in lists or search results', async () => {
      const list = await mallory.get('/api/v1/diagrams').expect(200);
      expect(list.body).toMatchObject({ total: 0, items: [] });

      for (const query of [
        'search=Confidential',
        'search=Initech',
        `folderId=${folderId}`,
        'trashed=true',
        'favorite=false',
      ]) {
        const response = await mallory
          .get(`/api/v1/diagrams?${query}`)
          .expect(200);
        expect(response.body.total).toBe(0);
      }
    });

    it.each([
      ['rename it', 'patch', '', { title: 'Pwned' }],
      ['overwrite its code', 'patch', '', { code: 'pie\n', version: 1 }],
      ['star it', 'patch', '', { isFavorite: true }],
      ['restyle it', 'patch', '', { theme: 'dark' }],
      ['move it', 'post', '/move', { folderId: null }],
      ['restore it', 'post', '/restore', undefined],
      ['duplicate it', 'post', '/duplicate', undefined],
      ['trash it', 'delete', '', undefined],
      ['permanently delete it', 'delete', '?permanent=true', undefined],
    ] as const)('cannot %s', async (_label, method, suffix, body) => {
      const path = `/api/v1/diagrams/${diagramId}${suffix}`;
      const response =
        method === 'delete'
          ? await mallory.delete(path)
          : await mallory[method](path, body);
      expect(response.status).toBe(404);
      expect(response.body.code).toBe('diagram_not_found');
      await expectUntouched();
      // Nothing was copied into Mallory's account either.
      expect(await diagrams().countBy({ ownerId: mallory.id })).toBe(0);
    });

    it('stays out of reach while it is in the trash', async () => {
      await alice.delete(`/api/v1/diagrams/${diagramId}`).expect(204);

      await mallory.get(`/api/v1/diagrams/${diagramId}`).expect(404);
      await mallory.post(`/api/v1/diagrams/${diagramId}/restore`).expect(404);
      await mallory
        .delete(`/api/v1/diagrams/${diagramId}?permanent=true`)
        .expect(404);

      // Emptying Mallory's own trash must not empty Alice's.
      const emptied = await mallory.delete('/api/v1/trash').expect(200);
      expect(emptied.body).toEqual({ deleted: 0 });
      expect(await diagrams().count({ withDeleted: true })).toBe(1);
    });
  });

  describe("another user's folders", () => {
    it('are not listed', async () => {
      const response = await mallory.get('/api/v1/folders').expect(200);
      expect(response.body).toEqual([]);
    });

    it('cannot be renamed, moved or deleted', async () => {
      await mallory
        .patch(`/api/v1/folders/${folderId}`, { name: 'Pwned' })
        .expect(404);
      const own = (await mallory.post('/api/v1/folders', { name: 'Mine' }))
        .body;
      await mallory
        .patch(`/api/v1/folders/${folderId}`, { parentId: own.id })
        .expect(404);
      await mallory.delete(`/api/v1/folders/${folderId}`).expect(404);

      expect(await folders().findOneByOrFail({ id: folderId })).toMatchObject({
        name: 'Board',
        parentId: null,
        ownerId: alice.id,
      });
      await expectUntouched();
    });

    it("cannot be used as a home for the attacker's own things", async () => {
      // A folder inside Alice's folder...
      await mallory
        .post('/api/v1/folders', { name: 'Implant', parentId: folderId })
        .expect(404);
      // ...moving one of Mallory's folders under it...
      const own = (await mallory.post('/api/v1/folders', { name: 'Mine' }))
        .body;
      await mallory
        .patch(`/api/v1/folders/${own.id}`, { parentId: folderId })
        .expect(404);
      // ...creating a diagram in it...
      await mallory
        .post('/api/v1/diagrams', { title: 'Planted', folderId })
        .expect(404);
      // ...or moving a diagram into it.
      const planted = (await mallory.post('/api/v1/diagrams', {})).body;
      await mallory
        .post(`/api/v1/diagrams/${planted.id}/move`, { folderId })
        .expect(404);
      await mallory
        .patch(`/api/v1/diagrams/${planted.id}`, { folderId })
        .expect(404);

      expect(await folders().countBy({ parentId: folderId })).toBe(0);
      expect(await diagrams().countBy({ folderId })).toBe(1);
      expect((await alice.get('/api/v1/folders')).body).toHaveLength(1);
    });

    it('may reuse a name: uniqueness is per owner', async () => {
      await mallory.post('/api/v1/folders', { name: 'Board' }).expect(201);
    });
  });

  describe('anonymous visitors', () => {
    it.each([
      ['get', '/api/v1/diagrams'],
      ['post', '/api/v1/diagrams'],
      ['get', '/api/v1/diagrams/:id'],
      ['patch', '/api/v1/diagrams/:id'],
      ['delete', '/api/v1/diagrams/:id'],
      ['post', '/api/v1/diagrams/:id/move'],
      ['post', '/api/v1/diagrams/:id/restore'],
      ['post', '/api/v1/diagrams/:id/duplicate'],
      ['delete', '/api/v1/trash'],
      ['get', '/api/v1/folders'],
      ['post', '/api/v1/folders'],
      ['patch', '/api/v1/folders/:folder'],
      ['delete', '/api/v1/folders/:folder'],
    ] as const)('%s %s requires authentication', async (method, route) => {
      const path = route.replace(':id', diagramId).replace(':folder', folderId);
      const response = await request(h.testApp.app.getHttpServer())[method](
        path,
      );
      expect(response.status).toBe(401);
      expect(response.body.code).toBe('unauthenticated');
      await expectUntouched();
    });
  });

  describe('the live connection (WebSocket)', () => {
    // How live editing treats people who *do* have access — and the moment
    // they lose it — is covered in collab.e2e-spec.ts.
    it('shows another user out without sending a byte of the diagram', async () => {
      const url = await liveUrl(h.testApp);
      const refused = await knock(
        `${url}/${diagramId}`,
        browserHeaders(mallory.jar),
      );
      expect(refused).toEqual({
        kind: 'closed',
        code: COLLAB_CLOSE.gone,
        reason: 'Diagram not found',
        received: 0,
      });
      // Indistinguishable from a diagram that does not exist.
      expect(
        await knock(
          `${url}/00000000-0000-4000-8000-000000000000`,
          browserHeaders(mallory.jar),
        ),
      ).toEqual(refused);
    });

    it('takes nothing from another user, and tells them nothing, while the owner is editing', async () => {
      const url = await liveUrl(h.testApp);
      const owner = new LiveClient(url, alice.jar, diagramId);
      const intruder = new LiveClient(url, mallory.jar, diagramId);
      try {
        await owner.synced();
        intruder.type('DEFACED\n', 0);
        owner.type('  Sign --> Announce\n');
        await waitFor(
          () => intruder.closes.length > 0,
          'the intruder to be shown out',
        );
        // The owner's edit is saved; nothing else happened to the diagram.
        await alice.get(`/api/v1/diagrams/${diagramId}`).expect(200);

        expect(intruder.provider.synced).toBe(false);
        expect(intruder.code).toBe('DEFACED\n');
        expect(intruder.meta).toBeNull();
        expect(intruder.others).toEqual([]);
        expect(owner.code).toBe(`${SECRET}  Sign --> Announce\n`);
        expect(owner.others).toEqual([]);
        expect((await diagrams().findOneByOrFail({ id: diagramId })).code).toBe(
          `${SECRET}  Sign --> Announce\n`,
        );
      } finally {
        owner.close();
        intruder.close();
      }
    });

    it('does not open for anonymous visitors, nor for pages of other sites', async () => {
      const url = await liveUrl(h.testApp);
      expect(
        await knock(`${url}/${diagramId}`, browserHeaders(null)),
      ).toMatchObject({
        kind: 'closed',
        code: COLLAB_CLOSE.unauthenticated,
        received: 0,
      });
      // Even the owner's own cookies do not help a page from elsewhere.
      expect(
        await knock(
          `${url}/${diagramId}`,
          browserHeaders(alice.jar, 'https://evil.example'),
        ),
      ).toEqual({ kind: 'refused', status: 403 });
      await expectUntouched();
    });
  });

  describe('deleting an account', () => {
    it("removes that user's diagrams and folders, and nobody else's", async () => {
      const malloryDiagram = (await mallory.post('/api/v1/diagrams', {})).body;
      await mallory.post('/api/v1/folders', { name: 'Mine' }).expect(201);

      await alice.delete('/api/v1/me').expect(204);

      expect(await diagrams().countBy({ ownerId: alice.id })).toBe(0);
      expect(await folders().countBy({ ownerId: alice.id })).toBe(0);
      expect(await diagrams().countBy({ ownerId: mallory.id })).toBe(1);
      expect(await folders().countBy({ ownerId: mallory.id })).toBe(1);
      await mallory.get(`/api/v1/diagrams/${malloryDiagram.id}`).expect(200);
    });
  });
});
