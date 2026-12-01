import { MAX_VERSIONS_PER_DIAGRAM } from '@freagram/shared';
import { Diagram, DiagramVersion } from '../src/database/entities';
import { DiagramsService } from '../src/diagrams/diagrams.service';
import { VersionsService } from '../src/diagrams/versions.service';
import { type Harness, type TestUser, createHarness } from './support/harness';

const V = (n: number) => `flowchart TD\n  step${n} --> done\n`;

describe('Version history (e2e)', () => {
  let h: Harness;
  let ada: TestUser;
  let id: string;

  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(() => h.close());
  beforeEach(async () => {
    await h.testApp.resetDatabase();
    ada = await h.user('Ada Lovelace');
    id = (await ada.post('/api/v1/diagrams', { title: 'Plan', code: V(1) }))
      .body.id;
  });

  const versions = () => h.testApp.dataSource.getRepository(DiagramVersion);
  const diagrams = () => h.testApp.dataSource.getRepository(Diagram);

  async function save(code: string, extra: object = {}, user = ada) {
    const current = (await user.get(`/api/v1/diagrams/${id}`)).body;
    return user
      .patch(`/api/v1/diagrams/${id}`, {
        code,
        version: current.version,
        ...extra,
      })
      .expect(200);
  }

  async function history(user = ada) {
    const response = await user
      .get(`/api/v1/diagrams/${id}/versions`)
      .expect(200);
    return response.body as {
      total: number;
      items: Array<{
        id: string;
        version: number;
        reason: string;
        via: string;
        authorName: string;
        isCurrent: boolean;
        sizeBytes: number;
      }>;
    };
  }

  /** Pretends the newest entry was last written `seconds` ago. */
  async function ageNewest(seconds: number, alsoCreated = false) {
    const [newest] = await versions().find({
      where: { diagramId: id },
      order: { createdAt: 'DESC', version: 'DESC' },
      take: 1,
    });
    const then = new Date(Date.now() - seconds * 1000);
    await versions().update(
      { id: newest.id },
      alsoCreated
        ? { lastWriteAt: then, createdAt: then }
        : { lastWriteAt: then },
    );
  }

  describe('what gets recorded', () => {
    it('starts with the diagram as it was created', async () => {
      const { total, items } = await history();
      expect(total).toBe(1);
      expect(items[0]).toMatchObject({
        version: 1,
        reason: 'create',
        via: 'web',
        authorName: 'Ada Lovelace',
        isCurrent: true,
        sizeBytes: Buffer.byteLength(V(1)),
      });
      // Lists never carry the source.
      expect(items[0]).not.toHaveProperty('code');
    });

    it('merges a burst of autosaves into one entry', async () => {
      await save(V(2));
      await save(V(3));
      await save(V(4));

      const { items } = await history();
      // The creation, plus one entry for the whole burst.
      expect(items.map((item) => item.reason)).toEqual(['edit', 'create']);
      expect(items[0]).toMatchObject({ version: 4, isCurrent: true });
      const newest = await ada
        .get(`/api/v1/diagrams/${id}/versions/${items[0].id}`)
        .expect(200);
      expect(newest.body.code).toBe(V(4));
    });

    it('starts a new entry after a pause in editing', async () => {
      await save(V(2));
      await ageNewest(31);
      await save(V(3));
      const { items } = await history();
      expect(items.map((item) => item.version)).toEqual([3, 2, 1]);
    });

    it('does not let one long session collapse into a single entry', async () => {
      await save(V(2));
      // The diagram was created 10 minutes ago and has been edited without
      // a pause for the last 6: the burst is over its 5-minute limit.
      const minutesAgo = (minutes: number) =>
        new Date(Date.now() - minutes * 60 * 1000);
      await versions().update(
        { diagramId: id, reason: 'create' },
        { createdAt: minutesAgo(10), lastWriteAt: minutesAgo(10) },
      );
      await versions().update(
        { diagramId: id, reason: 'edit' },
        { createdAt: minutesAgo(6), lastWriteAt: new Date(Date.now() - 1000) },
      );

      await save(V(3));
      const { items } = await history();
      expect(items.map((item) => item.version)).toEqual([3, 2, 1]);
    });

    it('treats an explicit save as a point of its own', async () => {
      await save(V(2), { checkpoint: true });
      await save(V(3));
      const { items } = await history();
      expect(items.map((item) => item.version)).toEqual([3, 2, 1]);
    });

    it('can mark the current state as a checkpoint without changing it', async () => {
      await save(V(2));
      // Ctrl+S when everything is already saved.
      await ada
        .patch(`/api/v1/diagrams/${id}`, { checkpoint: true })
        .expect(200);
      await save(V(3));
      const { items } = await history();
      expect(items.map((item) => item.version)).toEqual([3, 2, 1]);
      expect((await diagrams().findOneByOrFail({ id })).version).toBe(3);
    });

    it('does not record renames, restyling or unchanged saves', async () => {
      await ada
        .patch(`/api/v1/diagrams/${id}`, { title: 'Renamed' })
        .expect(200);
      await ada
        .patch(`/api/v1/diagrams/${id}`, { theme: 'forest' })
        .expect(200);
      await save(V(1)); // identical source
      expect((await history()).total).toBe(1);
    });

    it('records nothing when a save loses to a conflict', async () => {
      await ada
        .patch(`/api/v1/diagrams/${id}`, { code: V(9), version: 7 })
        .expect(409);
      expect((await history()).total).toBe(1);
    });

    it('gives a duplicate a history of its own', async () => {
      await save(V(2), { checkpoint: true });
      const copy = (
        await ada.post(`/api/v1/diagrams/${id}/duplicate`).expect(201)
      ).body;
      const copyHistory = await ada
        .get(`/api/v1/diagrams/${copy.id}/versions`)
        .expect(200);
      expect(copyHistory.body.total).toBe(1);
      expect(copyHistory.body.items[0]).toMatchObject({
        reason: 'create',
        version: 1,
      });
    });

    it('attributes API-key edits to "<key name> (API)" and never merges them', async () => {
      // API keys arrive in a later milestone; the attribution logic is here.
      const service = h.testApp.app.get(DiagramsService);
      const agent = {
        kind: 'apiKey' as const,
        userId: ada.id,
        apiKeyId: '7d9f2c1e-0000-4000-8000-000000000001',
        apiKeyName: 'ci-bot',
        scopes: ['diagrams:read', 'diagrams:write'] as const,
      };
      await service.update(agent, id, { code: V(2), version: 1 });
      await service.update(agent, id, { code: V(3), version: 2 });

      const { items } = await history();
      expect(
        items.map((item) => [item.version, item.authorName, item.via]),
      ).toEqual([
        [3, 'ci-bot (API)', 'api'],
        [2, 'ci-bot (API)', 'api'],
        [1, 'Ada Lovelace', 'web'],
      ]);
    });

    it("never merges one author's edits into another's entry", async () => {
      const service = h.testApp.app.get(DiagramsService);
      await save(V(2));
      await service.update(
        {
          kind: 'apiKey',
          userId: ada.id,
          apiKeyId: '7d9f2c1e-0000-4000-8000-000000000002',
          apiKeyName: 'agent',
          scopes: ['diagrams:write'],
        },
        id,
        { code: V(3), version: 2 },
      );
      await save(V(4));
      const { items } = await history();
      expect(items.map((item) => item.authorName)).toEqual([
        'Ada Lovelace',
        'agent (API)',
        'Ada Lovelace',
        'Ada Lovelace',
      ]);
    });

    it('keeps the author name as it was, even after a rename', async () => {
      await ada
        .patch('/api/v1/me', { name: 'Countess of Lovelace' })
        .expect(200);
      await ageNewest(31);
      await save(V(2));
      const { items } = await history();
      expect(items.map((item) => item.authorName)).toEqual([
        'Countess of Lovelace',
        'Ada Lovelace',
      ]);
    });
  });

  describe('reading', () => {
    it('returns one version with its source', async () => {
      await save(V(2), { checkpoint: true });
      const { items } = await history();
      const first = await ada
        .get(`/api/v1/diagrams/${id}/versions/${items[1].id}`)
        .expect(200);
      expect(first.body).toMatchObject({
        code: V(1),
        title: 'Plan',
        version: 1,
        isCurrent: false,
      });
    });

    it('paginates, newest first', async () => {
      for (let n = 2; n <= 5; n++) await save(V(n), { checkpoint: true });
      const page = await ada
        .get(`/api/v1/diagrams/${id}/versions?pageSize=2&page=2`)
        .expect(200);
      expect(page.body).toMatchObject({ total: 5, page: 2, pageSize: 2 });
      expect(
        page.body.items.map((item: { version: number }) => item.version),
      ).toEqual([3, 2]);
      // Only the newest entry of the first page is "current".
      expect(
        page.body.items.some((item: { isCurrent: boolean }) => item.isCurrent),
      ).toBe(false);
    });

    it('answers 404 for a version of another diagram or an unknown id', async () => {
      const other = (await ada.post('/api/v1/diagrams', {})).body;
      const otherVersion = (
        await ada.get(`/api/v1/diagrams/${other.id}/versions`)
      ).body.items[0];

      const crossed = await ada
        .get(`/api/v1/diagrams/${id}/versions/${otherVersion.id}`)
        .expect(404);
      expect(crossed.body.code).toBe('version_not_found');
      await ada
        .post(`/api/v1/diagrams/${id}/versions/${otherVersion.id}/restore`, {})
        .expect(404);
      await ada
        .get(
          `/api/v1/diagrams/${id}/versions/0b5a4c8e-2f0b-4d67-9f43-0b8f3c1a2d11`,
        )
        .expect(404);
      await ada.get(`/api/v1/diagrams/${id}/versions/nope`).expect(400);
    });
  });

  describe('restoring', () => {
    it('brings back an old version as a new entry on top', async () => {
      await save(V(2), { checkpoint: true });
      await save(V(3), { checkpoint: true });
      const before = await history();
      const original = before.items.at(-1);

      const restored = await ada
        .post(`/api/v1/diagrams/${id}/versions/${original?.id}/restore`, {})
        .expect(200);
      expect(restored.body).toMatchObject({ code: V(1), version: 4 });
      expect(restored.headers['etag']).toBe('"4"');

      const after = await history();
      // Nothing was removed: the restore is the fourth entry.
      expect(after.items.map((item) => [item.version, item.reason])).toEqual([
        [4, 'restore'],
        [3, 'edit'],
        [2, 'edit'],
        [1, 'create'],
      ]);
      expect(after.items[0].isCurrent).toBe(true);
    });

    it('is a version change like any other: stale writers get a conflict', async () => {
      await save(V(2), { checkpoint: true });
      const original = (await history()).items.at(-1);
      await ada
        .post(`/api/v1/diagrams/${id}/versions/${original?.id}/restore`, {})
        .expect(200);

      // Someone still editing version 2 must not overwrite the restore.
      const stale = await ada
        .patch(`/api/v1/diagrams/${id}`, { code: V(9), version: 2 })
        .expect(409);
      expect(stale.body.currentVersion).toBe(3);
    });

    it('can be made conditional on the current version', async () => {
      await save(V(2), { checkpoint: true });
      const original = (await history()).items.at(-1);
      const refused = await ada
        .post(`/api/v1/diagrams/${id}/versions/${original?.id}/restore`, {
          version: 1,
        })
        .expect(409);
      expect(refused.body.code).toBe('version_conflict');
      await ada
        .post(`/api/v1/diagrams/${id}/versions/${original?.id}/restore`, {
          version: 2,
        })
        .expect(200);
    });

    it('is not possible while the diagram is in the trash', async () => {
      const original = (await history()).items[0];
      await ada.delete(`/api/v1/diagrams/${id}`).expect(204);
      // The history can still be read by the owner...
      expect((await history()).total).toBe(1);
      // ...but nothing can be changed.
      await ada
        .post(`/api/v1/diagrams/${id}/versions/${original.id}/restore`, {})
        .expect(404);
    });
  });

  describe('access', () => {
    it('is closed to other users, for every history endpoint', async () => {
      await save(V(2), { checkpoint: true });
      const [newest] = (await history()).items;
      const mallory = await h.user('Mallory');

      for (const response of [
        await mallory.get(`/api/v1/diagrams/${id}/versions`),
        await mallory.get(`/api/v1/diagrams/${id}/versions/${newest.id}`),
        await mallory.post(
          `/api/v1/diagrams/${id}/versions/${newest.id}/restore`,
          {},
        ),
      ]) {
        expect(response.status).toBe(404);
        expect(response.body.code).toBe('diagram_not_found');
        expect(JSON.stringify(response.body)).not.toContain('step');
      }
      expect((await diagrams().findOneByOrFail({ id })).version).toBe(2);
    });

    it('requires the CSRF token to restore', async () => {
      const [newest] = (await history()).items;
      const { as } = await import('./support/auth-helpers');
      await as(
        h.testApp,
        ada.jar,
        'post',
        `/api/v1/diagrams/${id}/versions/${newest.id}/restore`,
        { csrf: false },
      ).expect(403);
    });
  });

  describe('housekeeping', () => {
    it('is deleted together with the diagram', async () => {
      await save(V(2), { checkpoint: true });
      await ada.delete(`/api/v1/diagrams/${id}`).expect(204);
      expect(await versions().countBy({ diagramId: id })).toBe(2);
      await ada.delete(`/api/v1/diagrams/${id}?permanent=true`).expect(204);
      expect(await versions().countBy({ diagramId: id })).toBe(0);
    });

    it('survives the deletion of an author who was not the owner', async () => {
      // Recorded with another user as the author (as a collaborator would be).
      const grace = await h.user('Grace Hopper');
      await h.testApp.dataSource.transaction(async (manager) => {
        const diagram = await manager
          .getRepository(Diagram)
          .findOneByOrFail({ id });
        await h.testApp.app.get(VersionsService).record(
          manager,
          { ...diagram, version: 2, code: V(2) },
          {
            key: `user:${grace.id}`,
            userId: grace.id,
            label: 'Grace Hopper',
            via: 'web',
          },
          { reason: 'edit', seal: true },
        );
      });
      await grace.delete('/api/v1/me').expect(204);

      const { items } = await history();
      expect(items[0]).toMatchObject({ authorName: 'Grace Hopper' });
      const stored = await versions().findOneByOrFail({ id: items[0].id });
      expect(stored.createdByUserId).toBeNull();
    });

    it('caps the stored history per diagram, dropping the oldest entries', async () => {
      // A long history: MAX + 5 old entries (versions 2 … MAX + 6), written
      // over a year ago, on top of today's creation entry.
      const extra = 5;
      await h.testApp.dataSource.query(
        `INSERT INTO diagram_versions
           (diagram_id, version, title, code, reason, via, author_key, author_label, sealed, created_at, last_write_at)
         SELECT $1, n + 1, 'Plan', 'flowchart TD', 'edit', 'web', 'user:x', 'Bulk', true,
                now() - make_interval(days => 400) + make_interval(mins => n),
                now() - make_interval(days => 400) + make_interval(mins => n)
           FROM generate_series(1, $2::int) AS n`,
        [id, MAX_VERSIONS_PER_DIAGRAM + extra],
      );
      await diagrams().update(
        { id },
        { version: MAX_VERSIONS_PER_DIAGRAM + extra + 1 },
      );

      await save(V(2), { checkpoint: true });

      // MAX + 5 old + the creation + the new one = MAX + 7 → 7 are dropped.
      expect(await versions().countBy({ diagramId: id })).toBe(
        MAX_VERSIONS_PER_DIAGRAM,
      );
      const { items } = await history();
      expect(items[0]).toMatchObject({ reason: 'edit', isCurrent: true });
      // Gone: the seven oldest (versions 2 … 8). Kept: everything newer.
      expect(await versions().countBy({ diagramId: id, version: 2 })).toBe(0);
      expect(await versions().countBy({ diagramId: id, version: 8 })).toBe(0);
      expect(await versions().countBy({ diagramId: id, version: 9 })).toBe(1);
      expect(
        await versions().countBy({ diagramId: id, reason: 'create' }),
      ).toBe(1);
    });
  });
});
