import request from 'supertest';
import { Diagram, Folder } from '../src/database/entities';
import { type Harness, type TestUser, createHarness } from './support/harness';

/**
 * The central security property of the product: one user's diagrams and
 * folders are invisible and untouchable to every other user.
 *
 * Alice owns the data; Mallory is another, legitimately signed-in user.
 * (Sharing — the only sanctioned way across this boundary — is covered by its
 * own suite.)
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
