import { MAX_DIAGRAM_BYTES } from '@freagram/shared';
import { Diagram } from '../src/database/entities';
import { DiagramsService } from '../src/diagrams/diagrams.service';
import { as } from './support/auth-helpers';
import { type Harness, type TestUser, createHarness } from './support/harness';

const SEQUENCE = 'sequenceDiagram\n  Alice->>Bob: Hello\n';
const DAY_MS = 24 * 60 * 60 * 1000;

describe('Diagrams (e2e)', () => {
  let h: Harness;
  let ada: TestUser;

  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(() => h.close());
  beforeEach(async () => {
    await h.testApp.resetDatabase();
    ada = await h.user('Ada');
  });

  const diagrams = () => h.testApp.dataSource.getRepository(Diagram);

  async function create(body: object = {}, user: TestUser = ada) {
    const response = await user.post('/api/v1/diagrams', body).expect(201);
    return response.body as {
      id: string;
      version: number;
      title: string;
      code: string;
      updatedAt: string;
    };
  }

  describe('creating', () => {
    it('creates a blank diagram with sensible defaults', async () => {
      const response = await ada.post('/api/v1/diagrams', {}).expect(201);
      expect(response.body).toMatchObject({
        title: 'Untitled diagram',
        kind: 'flowchart',
        theme: 'default',
        layout: 'elk',
        folderId: null,
        isFavorite: false,
        version: 1,
        ownerId: ada.id,
        role: 'owner',
        deletedAt: null,
      });
      expect(response.body.code).toMatch(/^flowchart TD/);
      expect(response.headers['etag']).toBe('"1"');
    });

    it('stores what it is given and detects the diagram kind', async () => {
      const response = await ada
        .post('/api/v1/diagrams', {
          title: '  Greeting  ',
          code: SEQUENCE,
          theme: 'forest',
          layout: 'dagre',
        })
        .expect(201);
      expect(response.body).toMatchObject({
        title: 'Greeting',
        code: SEQUENCE,
        kind: 'sequence',
        theme: 'forest',
        layout: 'dagre',
      });
    });

    it('accepts a diagram of exactly 1 MB and rejects one byte more', async () => {
      const atLimit = `flowchart TD\n%% ${'x'.repeat(MAX_DIAGRAM_BYTES - 16)}`;
      expect(Buffer.byteLength(atLimit)).toBe(MAX_DIAGRAM_BYTES);
      const created = await create({ code: atLimit });
      expect(created.code.length).toBe(MAX_DIAGRAM_BYTES);

      const tooBig = await ada
        .post('/api/v1/diagrams', { code: `${atLimit}x` })
        .expect(400);
      expect(tooBig.body.code).toBe('validation_failed');
      expect(tooBig.body.details.join(' ')).toContain('at most 1 MB');
      // The oversized source is never echoed back.
      expect(JSON.stringify(tooBig.body).length).toBeLessThan(500);
    });

    it('measures the limit in bytes, not characters', async () => {
      const multiByte = '漢'.repeat(Math.floor(MAX_DIAGRAM_BYTES / 3) + 1);
      expect(multiByte.length).toBeLessThan(MAX_DIAGRAM_BYTES);
      await ada.post('/api/v1/diagrams', { code: multiByte }).expect(400);
    });

    it('rejects a request body beyond the transport limit', async () => {
      const response = await ada
        .post('/api/v1/diagrams', { code: 'x'.repeat(4 * 1024 * 1024) })
        .expect(413);
      expect(response.body.code).toBe('payload_too_large');
    });

    it.each([
      ['an unknown theme', { theme: 'rainbow' }],
      ['an unknown layout', { layout: 'spiral' }],
      ['an empty title', { title: '   ' }],
      ['an over-long title', { title: 't'.repeat(201) }],
      ['a NUL character in the code', { code: 'flowchart TD\n\u0000' }],
      ['a NUL character in the title', { title: 'a\u0000b' }],
      ['a non-string code', { code: 42 }],
      ['a malformed folder id', { folderId: 'nope' }],
      ['an unknown property', { ownerId: 'someone-else' }],
    ])('rejects %s', async (_label, body) => {
      const response = await ada.post('/api/v1/diagrams', body).expect(400);
      expect(response.body.code).toBe('validation_failed');
    });

    it('requires the CSRF token', async () => {
      await as(h.testApp, ada.jar, 'post', '/api/v1/diagrams', { csrf: false })
        .send({})
        .expect(403);
      expect(await diagrams().count()).toBe(0);
    });
  });

  describe('reading', () => {
    it('returns the full diagram with an ETag', async () => {
      const created = await create({ code: SEQUENCE });
      const response = await ada
        .get(`/api/v1/diagrams/${created.id}`)
        .expect(200);
      expect(response.body.code).toBe(SEQUENCE);
      expect(response.headers['etag']).toBe('"1"');
    });

    it('answers 404 for an unknown id and 400 for a malformed one', async () => {
      const missing = await ada
        .get('/api/v1/diagrams/0b5a4c8e-2f0b-4d67-9f43-0b8f3c1a2d11')
        .expect(404);
      expect(missing.body.code).toBe('diagram_not_found');
      const malformed = await ada
        .get('/api/v1/diagrams/not-a-uuid')
        .expect(400);
      expect(malformed.body.code).toBe('invalid_id');
    });
  });

  describe('listing', () => {
    it('returns summaries without the source', async () => {
      const long = `flowchart TD\n${'  A --> B\n'.repeat(200)}`;
      await create({ title: 'Long one', code: long });

      const response = await ada.get('/api/v1/diagrams').expect(200);
      expect(response.body).toMatchObject({ total: 1, page: 1, pageSize: 50 });
      const [item] = response.body.items;
      expect(item.code).toBeUndefined();
      expect(item.excerpt.length).toBeLessThanOrEqual(281);
      expect(item.excerpt.endsWith('…')).toBe(true);
      expect(item.sizeBytes).toBe(Buffer.byteLength(long));
      expect(item).toMatchObject({ title: 'Long one', role: 'owner' });
    });

    it('counts the groups of a flowchart, as the full diagram does', async () => {
      const grouped = [
        'flowchart LR',
        '  subgraph a [A]',
        '    subgraph b',
        '      x',
        '    end',
        '  end',
        '  subgraphs --> y',
        '',
      ].join('\n');
      const created = await create({ code: grouped });
      await create({ code: SEQUENCE });

      const response = await ada.get('/api/v1/diagrams').expect(200);
      const parts = Object.fromEntries(
        response.body.items.map((item: { id: string; parts: number }) => [
          item.id,
          item.parts,
        ]),
      );
      expect(parts[created.id]).toBe(2);
      expect(Object.values(parts).sort()).toEqual([0, 2]);
      const full = await ada.get(`/api/v1/diagrams/${created.id}`).expect(200);
      expect(full.body.parts).toBe(2);
    });

    it('orders by most recently edited by default', async () => {
      const first = await create({ title: 'First' });
      await create({ title: 'Second' });
      await ada
        .patch(`/api/v1/diagrams/${first.id}`, { title: 'First, edited' })
        .expect(200);

      const response = await ada.get('/api/v1/diagrams').expect(200);
      expect(
        response.body.items.map((item: { title: string }) => item.title),
      ).toEqual(['First, edited', 'Second']);
    });

    it('sorts by title without regard to case', async () => {
      for (const title of ['banana', 'Apple', 'cherry'])
        await create({ title });
      const ascending = await ada
        .get('/api/v1/diagrams?sort=title')
        .expect(200);
      expect(
        ascending.body.items.map((item: { title: string }) => item.title),
      ).toEqual(['Apple', 'banana', 'cherry']);
      const descending = await ada
        .get('/api/v1/diagrams?sort=title&order=desc')
        .expect(200);
      expect(descending.body.items[0].title).toBe('cherry');
    });

    it('paginates', async () => {
      for (let i = 1; i <= 5; i++) await create({ title: `Diagram ${i}` });
      const page1 = await ada
        .get('/api/v1/diagrams?sort=title&pageSize=2&page=1')
        .expect(200);
      const page3 = await ada
        .get('/api/v1/diagrams?sort=title&pageSize=2&page=3')
        .expect(200);
      expect(page1.body).toMatchObject({ total: 5, page: 1, pageSize: 2 });
      expect(page1.body.items).toHaveLength(2);
      expect(page3.body.items.map((i: { title: string }) => i.title)).toEqual([
        'Diagram 5',
      ]);
    });

    it.each([
      'pageSize=0',
      'pageSize=101',
      'page=0',
      'page=abc',
      'sort=owner',
      'order=sideways',
      'favorite=maybe',
      'folderId=nope',
    ])('rejects the query %s', async (query) => {
      await ada.get(`/api/v1/diagrams?${query}`).expect(400);
    });

    it('filters favourites', async () => {
      const starred = await create({ title: 'Starred' });
      await create({ title: 'Plain' });
      await ada
        .patch(`/api/v1/diagrams/${starred.id}`, { isFavorite: true })
        .expect(200);

      const response = await ada
        .get('/api/v1/diagrams?favorite=true')
        .expect(200);
      expect(
        response.body.items.map((i: { title: string }) => i.title),
      ).toEqual(['Starred']);
    });
  });

  describe('searching', () => {
    beforeEach(async () => {
      await create({
        title: 'Checkout flow',
        code: 'flowchart TD\n  Cart --> Pay',
      });
      await create({ title: 'Login', code: SEQUENCE });
      await create({ title: '100% done_deal', code: 'pie\n  "a" : 1' });
    });

    const titles = async (search: string) => {
      const response = await ada
        .get(`/api/v1/diagrams?sort=title&search=${encodeURIComponent(search)}`)
        .expect(200);
      return response.body.items.map((item: { title: string }) => item.title);
    };

    it('matches the title, ignoring case', async () => {
      expect(await titles('CHECKOUT')).toEqual(['Checkout flow']);
    });

    it('matches the Mermaid source', async () => {
      expect(await titles('alice->>bob')).toEqual(['Login']);
      expect(await titles('Cart')).toEqual(['Checkout flow']);
    });

    it('treats % and _ literally', async () => {
      expect(await titles('100%')).toEqual(['100% done_deal']);
      expect(await titles('done_deal')).toEqual(['100% done_deal']);
      // As wildcards these would match every diagram.
      expect(await titles('%')).toEqual(['100% done_deal']);
      expect(await titles('_')).toEqual(['100% done_deal']);
    });

    it('returns nothing when nothing matches', async () => {
      expect(await titles('zeppelin')).toEqual([]);
    });

    it('is not an SQL injection vector', async () => {
      expect(await titles("'; DROP TABLE diagrams; --")).toEqual([]);
      expect(await diagrams().count()).toBe(3);
    });
  });

  describe('updating', () => {
    it('renames without touching the version', async () => {
      const created = await create();
      const response = await ada
        .patch(`/api/v1/diagrams/${created.id}`, { title: 'Renamed' })
        .expect(200);
      expect(response.body).toMatchObject({ title: 'Renamed', version: 1 });
      expect(
        new Date(response.body.updatedAt).getTime(),
      ).toBeGreaterThanOrEqual(new Date(created.updatedAt).getTime());
    });

    it('replaces the code when given the current version', async () => {
      const created = await create();
      const response = await ada
        .patch(`/api/v1/diagrams/${created.id}`, { code: SEQUENCE, version: 1 })
        .expect(200);
      expect(response.body).toMatchObject({
        code: SEQUENCE,
        kind: 'sequence',
        version: 2,
      });
      expect(response.headers['etag']).toBe('"2"');
    });

    it('accepts the version as an If-Match header', async () => {
      const created = await create();
      const response = await ada
        .patch(`/api/v1/diagrams/${created.id}`, { code: SEQUENCE })
        .set('If-Match', '"1"')
        .expect(200);
      expect(response.body.version).toBe(2);

      const malformed = await ada
        .patch(`/api/v1/diagrams/${created.id}`, { code: 'pie\n' })
        .set('If-Match', 'latest')
        .expect(400);
      expect(malformed.body.code).toBe('invalid_if_match');
    });

    it('refuses to change the code without a version', async () => {
      const created = await create();
      const response = await ada
        .patch(`/api/v1/diagrams/${created.id}`, { code: SEQUENCE })
        .expect(428);
      expect(response.body.code).toBe('version_required');
      expect((await diagrams().findOneByOrFail({ id: created.id })).code).toBe(
        created.code,
      );
    });

    it('rejects a stale version with 409 and leaves the diagram alone', async () => {
      const created = await create();
      await ada
        .patch(`/api/v1/diagrams/${created.id}`, {
          code: 'flowchart LR\n  Human --> Edit\n',
          version: 1,
        })
        .expect(200);

      // An agent that read version 1 now tries to write.
      const response = await ada
        .patch(`/api/v1/diagrams/${created.id}`, { code: SEQUENCE, version: 1 })
        .expect(409);
      expect(response.body).toMatchObject({
        statusCode: 409,
        code: 'version_conflict',
        currentVersion: 2,
      });
      const stored = await diagrams().findOneByOrFail({ id: created.id });
      expect(stored.code).toBe('flowchart LR\n  Human --> Edit\n');
      expect(stored.version).toBe(2);
    });

    it('lets exactly one of several simultaneous writers win', async () => {
      const created = await create();
      const responses = await Promise.all(
        Array.from({ length: 6 }, (_, index) =>
          ada.patch(`/api/v1/diagrams/${created.id}`, {
            code: `flowchart TD\n  Writer${index} --> Done\n`,
            version: 1,
          }),
        ),
      );
      const statuses = responses.map((response) => response.status).sort();
      expect(statuses).toEqual([200, 409, 409, 409, 409, 409]);
      const stored = await diagrams().findOneByOrFail({ id: created.id });
      expect(stored.version).toBe(2);
      const winner = responses.find((response) => response.status === 200);
      expect(stored.code).toBe(winner?.body.code);
    });

    it('does not bump the version when the code is unchanged', async () => {
      const created = await create({ code: SEQUENCE });
      const response = await ada
        .patch(`/api/v1/diagrams/${created.id}`, { code: SEQUENCE, version: 1 })
        .expect(200);
      expect(response.body.version).toBe(1);
    });

    it('checks the version on metadata changes too, when one is given', async () => {
      const created = await create();
      await ada
        .patch(`/api/v1/diagrams/${created.id}`, { title: 'X', version: 9 })
        .expect(409);
    });

    it('stars and restyles without changing version or edit time', async () => {
      const created = await create();
      const response = await ada
        .patch(`/api/v1/diagrams/${created.id}`, {
          isFavorite: true,
          theme: 'dark',
          layout: 'dagre',
        })
        .expect(200);
      expect(response.body).toMatchObject({
        isFavorite: true,
        theme: 'dark',
        layout: 'dagre',
        version: 1,
        updatedAt: created.updatedAt,
      });
    });

    it('validates the update body', async () => {
      const created = await create();
      for (const body of [
        { version: 0 },
        { version: 1.5 },
        { title: '' },
        { layout: 'grid' },
        { isFavorite: 'yes' },
        { code: 'x'.repeat(MAX_DIAGRAM_BYTES + 1), version: 1 },
        { id: 'new-id' },
      ]) {
        await ada.patch(`/api/v1/diagrams/${created.id}`, body).expect(400);
      }
    });
  });

  describe('trash', () => {
    it('moves a diagram to the trash and back', async () => {
      const created = await create({ title: 'Disposable' });
      await ada.delete(`/api/v1/diagrams/${created.id}`).expect(204);

      const live = await ada.get('/api/v1/diagrams').expect(200);
      expect(live.body.total).toBe(0);
      const trash = await ada.get('/api/v1/diagrams?trashed=true').expect(200);
      expect(trash.body.items).toHaveLength(1);
      expect(trash.body.items[0].deletedAt).not.toBeNull();

      // Still viewable by its owner (to preview before restoring)...
      const viewed = await ada
        .get(`/api/v1/diagrams/${created.id}`)
        .expect(200);
      expect(viewed.body.deletedAt).not.toBeNull();
      // ...but not editable while it is in the trash.
      await ada
        .patch(`/api/v1/diagrams/${created.id}`, { title: 'Zombie' })
        .expect(404);

      const restored = await ada
        .post(`/api/v1/diagrams/${created.id}/restore`)
        .expect(200);
      expect(restored.body.deletedAt).toBeNull();
      expect((await ada.get('/api/v1/diagrams')).body.total).toBe(1);
    });

    it('trashing twice is harmless and keeps the original trash date', async () => {
      const created = await create();
      await ada.delete(`/api/v1/diagrams/${created.id}`).expect(204);
      const first = await diagrams().findOneOrFail({
        where: { id: created.id },
        withDeleted: true,
      });
      await ada.delete(`/api/v1/diagrams/${created.id}`).expect(204);
      const second = await diagrams().findOneOrFail({
        where: { id: created.id },
        withDeleted: true,
      });
      expect(second.deletedAt).toEqual(first.deletedAt);
    });

    it('only deletes permanently from the trash', async () => {
      const created = await create();
      const refused = await ada
        .delete(`/api/v1/diagrams/${created.id}?permanent=true`)
        .expect(409);
      expect(refused.body.code).toBe('not_in_trash');

      await ada.delete(`/api/v1/diagrams/${created.id}`).expect(204);
      await ada
        .delete(`/api/v1/diagrams/${created.id}?permanent=true`)
        .expect(204);
      await ada.get(`/api/v1/diagrams/${created.id}`).expect(404);
      expect(await diagrams().count({ withDeleted: true })).toBe(0);
    });

    it('empties the trash without touching live diagrams', async () => {
      const keep = await create({ title: 'Keep' });
      for (const title of ['Gone 1', 'Gone 2']) {
        const doomed = await create({ title });
        await ada.delete(`/api/v1/diagrams/${doomed.id}`).expect(204);
      }
      const response = await ada.delete('/api/v1/trash').expect(200);
      expect(response.body).toEqual({ deleted: 2 });
      expect(await diagrams().count({ withDeleted: true })).toBe(1);
      await ada.get(`/api/v1/diagrams/${keep.id}`).expect(200);
    });

    it('purges diagrams that have been in the trash for more than 30 days', async () => {
      const old = await create({ title: 'Old' });
      const recent = await create({ title: 'Recent' });
      const live = await create({ title: 'Live' });
      await ada.delete(`/api/v1/diagrams/${old.id}`).expect(204);
      await ada.delete(`/api/v1/diagrams/${recent.id}`).expect(204);
      await diagrams()
        .createQueryBuilder()
        .update()
        .set({ deletedAt: new Date(Date.now() - 31 * DAY_MS) })
        .where('id = :id', { id: old.id })
        .execute();
      await diagrams()
        .createQueryBuilder()
        .update()
        .set({ deletedAt: new Date(Date.now() - 29 * DAY_MS) })
        .where('id = :id', { id: recent.id })
        .execute();

      const purged = await h.testApp.app
        .get(DiagramsService)
        .purgeExpiredTrash();
      expect(purged).toBe(1);
      const remaining = await diagrams().find({ withDeleted: true });
      expect(remaining.map((d) => d.id).sort()).toEqual(
        [recent.id, live.id].sort(),
      );
    });
  });

  describe('duplicating', () => {
    it('copies a diagram next to the original', async () => {
      const folder = await ada.post('/api/v1/folders', { name: 'Work' });
      const original = await create({
        title: 'Plan',
        code: SEQUENCE,
        theme: 'forest',
        folderId: folder.body.id,
      });
      const copy = await ada
        .post(`/api/v1/diagrams/${original.id}/duplicate`)
        .expect(201);
      expect(copy.body).toMatchObject({
        title: 'Plan (copy)',
        code: SEQUENCE,
        theme: 'forest',
        folderId: folder.body.id,
        version: 1,
        isFavorite: false,
      });
      expect(copy.body.id).not.toBe(original.id);
    });

    it('keeps the copied title within the length limit', async () => {
      const original = await create({ title: 't'.repeat(200) });
      const copy = await ada
        .post(`/api/v1/diagrams/${original.id}/duplicate`)
        .expect(201);
      expect(copy.body.title).toHaveLength(200);
      expect(copy.body.title.endsWith(' (copy)')).toBe(true);
    });
  });
});
