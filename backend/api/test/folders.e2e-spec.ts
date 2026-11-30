import { MAX_FOLDER_DEPTH } from '@freagram/shared';
import { Diagram, Folder } from '../src/database/entities';
import { type Harness, type TestUser, createHarness } from './support/harness';

describe('Folders (e2e)', () => {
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

  const folders = () => h.testApp.dataSource.getRepository(Folder);
  const diagrams = () => h.testApp.dataSource.getRepository(Diagram);

  async function folder(name: string, parentId?: string | null) {
    const response = await ada
      .post('/api/v1/folders', { name, parentId })
      .expect(201);
    return response.body as {
      id: string;
      name: string;
      parentId: string | null;
    };
  }

  async function diagramIn(folderId: string | null, title = 'Diagram') {
    const response = await ada
      .post('/api/v1/diagrams', { title, folderId })
      .expect(201);
    return response.body as { id: string };
  }

  it('creates nested folders and lists them with diagram counts', async () => {
    const work = await folder('Work');
    const specs = await folder('Specs', work.id);
    await diagramIn(work.id);
    await diagramIn(specs.id);
    const trashed = await diagramIn(specs.id);
    await ada.delete(`/api/v1/diagrams/${trashed.id}`).expect(204);

    const response = await ada.get('/api/v1/folders').expect(200);
    expect(response.body).toEqual([
      expect.objectContaining({
        id: specs.id,
        name: 'Specs',
        parentId: work.id,
        diagramCount: 1, // the trashed one does not count
      }),
      expect.objectContaining({
        id: work.id,
        name: 'Work',
        parentId: null,
        diagramCount: 1,
      }),
    ]);
  });

  it('trims names and rejects empty or over-long ones', async () => {
    expect((await folder('  Padded  ')).name).toBe('Padded');
    await ada.post('/api/v1/folders', { name: '   ' }).expect(400);
    await ada.post('/api/v1/folders', { name: 'n'.repeat(121) }).expect(400);
    await ada.post('/api/v1/folders', {}).expect(400);
    await ada
      .post('/api/v1/folders', { name: 'ok', parentId: 'not-a-uuid' })
      .expect(400);
  });

  it('does not allow two siblings with the same name, ignoring case', async () => {
    const work = await folder('Work');
    const clash = await ada
      .post('/api/v1/folders', { name: 'WORK' })
      .expect(409);
    expect(clash.body.code).toBe('folder_name_taken');

    // The same name is fine under a different parent.
    await folder('Work', work.id);
    await ada
      .post('/api/v1/folders', { name: 'work', parentId: work.id })
      .expect(409);
  });

  it('renames a folder, refusing a name that is taken', async () => {
    const a = await folder('Alpha');
    await folder('Beta');
    const renamed = await ada
      .patch(`/api/v1/folders/${a.id}`, { name: 'Gamma' })
      .expect(200);
    expect(renamed.body.name).toBe('Gamma');
    await ada.patch(`/api/v1/folders/${a.id}`, { name: 'beta' }).expect(409);
  });

  it('moves a folder into another and back to the top level', async () => {
    const a = await folder('A');
    const b = await folder('B');
    const moved = await ada
      .patch(`/api/v1/folders/${b.id}`, { parentId: a.id })
      .expect(200);
    expect(moved.body.parentId).toBe(a.id);
    const back = await ada
      .patch(`/api/v1/folders/${b.id}`, { parentId: null })
      .expect(200);
    expect(back.body.parentId).toBeNull();
  });

  it('refuses to move a folder into itself or its own descendants', async () => {
    const a = await folder('A');
    const b = await folder('B', a.id);
    const c = await folder('C', b.id);

    for (const target of [a.id, b.id, c.id]) {
      const response = await ada
        .patch(`/api/v1/folders/${a.id}`, { parentId: target })
        .expect(400);
      expect(response.body.code).toBe('folder_cycle');
    }
    expect((await folders().findOneByOrFail({ id: a.id })).parentId).toBeNull();
  });

  it('answers 404 for a parent that does not exist', async () => {
    const missing = '0b5a4c8e-2f0b-4d67-9f43-0b8f3c1a2d11';
    await ada
      .post('/api/v1/folders', { name: 'Orphan', parentId: missing })
      .expect(404);
    const a = await folder('A');
    await ada
      .patch(`/api/v1/folders/${a.id}`, { parentId: missing })
      .expect(404);
    await ada.patch(`/api/v1/folders/${missing}`, { name: 'x' }).expect(404);
    await ada.delete(`/api/v1/folders/${missing}`).expect(404);
  });

  it('limits how deeply folders can nest', async () => {
    let parentId: string | null = null;
    const chain: string[] = [];
    for (let level = 1; level <= MAX_FOLDER_DEPTH; level++) {
      const created = await folder(`Level ${level}`, parentId);
      chain.push(created.id);
      parentId = created.id;
    }
    const tooDeep = await ada
      .post('/api/v1/folders', { name: 'One too many', parentId })
      .expect(400);
    expect(tooDeep.body.code).toBe('folder_too_deep');

    // Moving a two-level subtree under the deepest allowed parent would
    // also exceed the limit.
    const top = await folder('Movable');
    await folder('Child', top.id);
    const refused = await ada
      .patch(`/api/v1/folders/${top.id}`, {
        parentId: chain[MAX_FOLDER_DEPTH - 2],
      })
      .expect(400);
    expect(refused.body.code).toBe('folder_too_deep');
  });

  it('deleting a folder removes its sub-folders and moves the diagrams to the trash', async () => {
    const work = await folder('Work');
    const specs = await folder('Specs', work.id);
    const keep = await folder('Personal');
    const inWork = await diagramIn(work.id, 'In work');
    const inSpecs = await diagramIn(specs.id, 'In specs');
    const elsewhere = await diagramIn(keep.id, 'Elsewhere');

    const response = await ada.delete(`/api/v1/folders/${work.id}`).expect(200);
    expect(response.body).toEqual({ trashed: 2 });

    expect((await folders().find()).map((f) => f.id)).toEqual([keep.id]);
    // Nothing was destroyed...
    expect(await diagrams().count({ withDeleted: true })).toBe(3);
    const live = await ada.get('/api/v1/diagrams').expect(200);
    expect(live.body.items.map((d: { id: string }) => d.id)).toEqual([
      elsewhere.id,
    ]);
    const trash = await ada.get('/api/v1/diagrams?trashed=true').expect(200);
    expect(trash.body.items.map((d: { id: string }) => d.id).sort()).toEqual(
      [inWork.id, inSpecs.id].sort(),
    );

    // ...and a restored diagram lands at the top level, its folder being gone.
    const restored = await ada
      .post(`/api/v1/diagrams/${inSpecs.id}/restore`)
      .expect(200);
    expect(restored.body).toMatchObject({ folderId: null, deletedAt: null });
  });

  it('files diagrams into folders and back out', async () => {
    const work = await folder('Work');
    const diagram = await diagramIn(null);

    const moved = await ada
      .post(`/api/v1/diagrams/${diagram.id}/move`, { folderId: work.id })
      .expect(200);
    expect(moved.body.folderId).toBe(work.id);

    const inFolder = await ada
      .get(`/api/v1/diagrams?folderId=${work.id}`)
      .expect(200);
    expect(inFolder.body.total).toBe(1);
    expect((await ada.get('/api/v1/diagrams?folderId=root')).body.total).toBe(
      0,
    );

    const out = await ada
      .post(`/api/v1/diagrams/${diagram.id}/move`, { folderId: null })
      .expect(200);
    expect(out.body.folderId).toBeNull();
    expect((await ada.get('/api/v1/diagrams?folderId=root')).body.total).toBe(
      1,
    );

    await ada.post(`/api/v1/diagrams/${diagram.id}/move`, {}).expect(400);
    await ada
      .post(`/api/v1/diagrams/${diagram.id}/move`, {
        folderId: '0b5a4c8e-2f0b-4d67-9f43-0b8f3c1a2d11',
      })
      .expect(404);
  });
});
