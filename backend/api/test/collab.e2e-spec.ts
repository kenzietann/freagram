import { COLLAB_CLOSE, type CollabUser, textHash } from '@freagram/shared';
import * as encoding from 'lib0/encoding';
import * as Y from 'yjs';
import { CollabService } from '../src/collab/collab.service';
import { encodeAwarenessEntries } from '../src/collab/protocol';
import { Diagram, DiagramCollabState } from '../src/database/entities';
import { createApiKey } from './support/api-key';
import {
  LiveClient,
  browserHeaders,
  knock,
  liveUrl,
  waitFor,
} from './support/collab';
import { type Harness, type TestUser, createHarness } from './support/harness';
import { type McpTestClient, connectAgent } from './support/mcp';

const CODE = 'flowchart TD\n  Draft --> Review\n';

/**
 * Live collaboration over real WebSockets, with the client the web app
 * uses, against the real application and a real PostgreSQL.
 *
 * Alice owns the diagram. Bob is invited to edit, Vera to view. Mallory is a
 * signed-in stranger.
 */
describe('Live collaboration (e2e)', () => {
  let h: Harness;
  let url: string;
  let alice: TestUser;
  let bob: TestUser;
  let vera: TestUser;
  let mallory: TestUser;
  let diagramId: string;
  let clients: LiveClient[];

  beforeAll(async () => {
    // Saves come quickly, so the tests do not have to wait for them.
    h = await createHarness({
      COLLAB_SAVE_DELAY_MS: '60',
      COLLAB_SAVE_MAX_WAIT_MS: '300',
    });
    url = await liveUrl(h.testApp);
  });
  afterAll(() => h.close());

  beforeEach(async () => {
    await h.testApp.resetDatabase();
    clients = [];
    alice = await h.user('Alice');
    bob = await h.user('Bob');
    vera = await h.user('Vera');
    mallory = await h.user('Mallory');
    diagramId = (
      await alice.post('/api/v1/diagrams', { title: 'Launch plan', code: CODE })
    ).body.id;
    await alice
      .post(`${base()}/collaborators`, { email: bob.email, role: 'editor' })
      .expect(201);
    await alice
      .post(`${base()}/collaborators`, { email: vera.email, role: 'viewer' })
      .expect(201);
  });

  afterEach(() => {
    for (const client of clients) client.close();
  });

  const base = (id = diagramId) => `/api/v1/diagrams/${id}`;
  const room = (id = diagramId) => `${url}/${id}`;
  const collab = () => h.testApp.app.get(CollabService);
  const stored = async (id = diagramId) =>
    h.testApp.dataSource.getRepository(Diagram).findOneOrFail({
      where: { id },
      withDeleted: true,
    });

  /** A tab of this person's, connected and in sync. */
  function join(user: TestUser, id = diagramId): Promise<LiveClient> {
    const client = new LiveClient(url, user.jar, id);
    clients.push(client);
    return client.synced();
  }

  /** A tab that is expected to be shown out: resolves with the close. */
  async function shownOut(client: LiveClient, code: number): Promise<void> {
    await waitFor(
      () => client.closes.some((close) => close.code === code),
      `the connection to be closed with ${code}`,
    );
  }

  const settled = () => new Promise((resolve) => setTimeout(resolve, 150));

  // -----------------------------------------------------------------------------------
  describe('who gets in', () => {
    it('lets the owner, an editor and a viewer in', async () => {
      for (const user of [alice, bob, vera]) {
        const client = await join(user);
        expect(client.code).toBe(CODE);
      }
    });

    it('tells a newcomer how the stored diagram stands', async () => {
      const client = await join(alice);
      expect(client.meta).toEqual({
        title: 'Launch plan',
        theme: 'default',
        layout: 'elk',
        version: 1,
        savedHash: textHash(CODE),
        savedAt: (await stored()).updatedAt.toISOString(),
        epoch: 1,
      });
    });

    it('shows out a caller without a session, having sent nothing', async () => {
      expect(await knock(room(), browserHeaders(null))).toEqual({
        kind: 'closed',
        code: COLLAB_CLOSE.unauthenticated,
        reason: 'Sign in again',
        received: 0,
      });
    });

    it('shows out a caller whose token is not genuine', async () => {
      const forged = alice.jar.clone();
      forged.set('fg_access', `${forged.value('fg_access')}x`);
      expect(await knock(room(), browserHeaders(forged))).toMatchObject({
        kind: 'closed',
        code: COLLAB_CLOSE.unauthenticated,
        received: 0,
      });
    });

    it('shows out a session that has signed out, token or not', async () => {
      const before = alice.jar.clone();
      await alice.post('/api/auth/logout').expect(204);
      expect(await knock(room(), browserHeaders(before))).toMatchObject({
        kind: 'closed',
        code: COLLAB_CLOSE.unauthenticated,
        received: 0,
      });
    });

    it('does not open for an API key: keys use the REST API and MCP', async () => {
      const key = await createApiKey(h.testApp, alice);
      expect(
        await knock(room(), {
          ...browserHeaders(null),
          Authorization: `Bearer ${key.key}`,
        }),
      ).toMatchObject({ kind: 'closed', code: COLLAB_CLOSE.unauthenticated });
    });

    it.each([
      ['another site', 'https://evil.example'],
      ['a look-alike', 'http://localhost:4200.evil.example'],
      ['the same host on another port', 'http://localhost:4201'],
      ['no origin at all', null],
    ])(
      'refuses the handshake from %s, even with a valid session',
      async (_what, origin) => {
        expect(await knock(room(), browserHeaders(alice.jar, origin))).toEqual({
          kind: 'refused',
          status: 403,
        });
      },
    );

    it('refuses handshakes for anything that is not a diagram', async () => {
      for (const path of [
        `${url}/not-a-uuid`,
        `${url}/${diagramId}/extra`,
        url,
        url.replace('/ws/diagrams', '/ws/other'),
        url.replace('/ws/diagrams', `/api/v1/diagrams/${diagramId}`),
      ]) {
        expect(await knock(path, browserHeaders(alice.jar))).toEqual({
          kind: 'refused',
          status: 404,
        });
      }
    });
  });

  // -----------------------------------------------------------------------------------
  describe('isolation: user A cannot read or edit user B’s diagram', () => {
    it('shows a stranger out without sending a byte of the diagram', async () => {
      expect(await knock(room(), browserHeaders(mallory.jar))).toEqual({
        kind: 'closed',
        code: COLLAB_CLOSE.gone,
        reason: 'Diagram not found',
        received: 0,
      });
    });

    it('answers exactly the same for a diagram that does not exist', async () => {
      const missing = '00000000-0000-4000-8000-000000000000';
      expect(await knock(room(missing), browserHeaders(mallory.jar))).toEqual(
        await knock(room(), browserHeaders(mallory.jar)),
      );
    });

    it('gives a stranger’s client nothing, and takes nothing from it', async () => {
      const intruder = new LiveClient(url, mallory.jar, diagramId);
      clients.push(intruder);
      intruder.type('DEFACED\n', 0);
      await shownOut(intruder, COLLAB_CLOSE.gone);

      expect(intruder.provider.synced).toBe(false);
      expect(intruder.code).toBe('DEFACED\n');
      expect((await stored()).code).toBe(CODE);
    });

    it('lets a viewer read along but ignores everything they send', async () => {
      const owner = await join(alice);
      const viewer = await join(vera);

      owner.type('  Review --> Publish\n');
      await waitFor(
        () => viewer.code.includes('Publish'),
        'the viewer to see it',
      );

      viewer.type('DEFACED\n', 0);
      viewer.text.delete(8, 9);
      await settled();

      expect(owner.code).toBe(`${CODE}  Review --> Publish\n`);
      const saved = (await alice.get(base()).expect(200)).body;
      expect(saved.code).toBe(`${CODE}  Review --> Publish\n`);
    });

    it('keeps one diagram’s edits out of another', async () => {
      const otherId = (
        await mallory.post('/api/v1/diagrams', { title: 'Mine', code: 'pie\n' })
      ).body.id;
      const theirs = await join(mallory, otherId);
      const ours = await join(alice);

      theirs.type('  "a": 1\n');
      ours.type('  Review --> Publish\n');
      await settled();

      expect(theirs.code).toBe('pie\n  "a": 1\n');
      expect(ours.code).toBe(`${CODE}  Review --> Publish\n`);
      expect(theirs.others).toHaveLength(0);
    });

    it('does not open a diagram in the trash, not even for its owner', async () => {
      await alice.delete(base()).expect(204);
      expect(await knock(room(), browserHeaders(alice.jar))).toMatchObject({
        kind: 'closed',
        code: COLLAB_CLOSE.gone,
        received: 0,
      });
    });
  });

  // -----------------------------------------------------------------------------------
  describe('editing together', () => {
    it('shows each person what the other types, and both end up the same', async () => {
      const a = await join(alice);
      const b = await join(bob);

      a.type('  Review --> Publish\n');
      b.type('%% reviewed by Bob\n', 0);

      const expected = `%% reviewed by Bob\n${CODE}  Review --> Publish\n`;
      await waitFor(
        () => a.code === expected && b.code === expected,
        'both to converge',
      );
    });

    it('saves by itself, and tells everyone when it has', async () => {
      const a = await join(alice);
      const b = await join(bob);
      a.type('  Review --> Publish\n');

      await waitFor(
        async () => (await stored()).code === a.code,
        'the edit to reach the database',
      );
      const row = await stored();
      expect(row.version).toBe(2);
      for (const client of [a, b]) {
        await waitFor(
          () => client.meta?.savedHash === textHash(client.code),
          'the client to hear that it is saved',
        );
        expect(client.meta?.version).toBe(2);
      }
    });

    it('lets the API read what was typed a moment ago', async () => {
      const a = await join(alice);
      a.type('  Review --> Publish\n');
      // No waiting for the save: asking is what triggers it.
      await waitFor(
        async () =>
          (await bob.get(base()).expect(200)).body.code ===
          `${CODE}  Review --> Publish\n`,
        'the API to return the new text',
        1000,
      );
    });

    it('lets the share page see what was typed a moment ago', async () => {
      const link = (
        await alice
          .post(`${base()}/share-links`, { role: 'viewer' })
          .expect(201)
      ).body;
      const a = await join(alice);
      a.type('  Review --> Publish\n');
      await waitFor(
        async () =>
          (await mallory.get(`/api/v1/shared/${link.token}`).expect(200)).body
            .code === `${CODE}  Review --> Publish\n`,
        'the share page to return the new text',
        1000,
      );
    });

    it('writes history in the names of the people who typed', async () => {
      const a = await join(alice);
      const b = await join(bob);

      a.type('  Review --> Publish\n');
      await alice.get(base()).expect(200);
      b.type('  Publish --> Done\n');
      await alice.get(base()).expect(200);
      a.type('%% almost there\n', 0);

      const history = (await alice.get(`${base()}/versions`).expect(200)).body;
      expect(
        history.items.map(
          (item: { authorName: string; via: string; reason: string }) =>
            `${item.reason} by ${item.authorName} via ${item.via}`,
        ),
      ).toEqual([
        // Alice's second turn joins the entry she shares with Bob.
        'edit by Alice and Bob via web',
        'edit by Alice via web',
        'create by Alice via web',
      ]);
      expect(history.items[0]).toMatchObject({ version: 4, isCurrent: true });
    });

    it('starts a new history entry after an explicit save', async () => {
      const a = await join(alice);
      a.type('  Review --> Publish\n');
      await alice.patch(base(), { checkpoint: true }).expect(200);
      a.type('  Publish --> Done\n');

      const { items } = (await alice.get(`${base()}/versions`).expect(200))
        .body;
      expect(items.map((item: { version: number }) => item.version)).toEqual([
        3, 2, 1,
      ]);
    });

    it('keeps the document, so a tab that was offline merges cleanly', async () => {
      const a = await join(alice);
      a.type('  Review --> Publish\n');
      await alice.get(base()).expect(200);

      const state = await h.testApp.dataSource
        .getRepository(DiagramCollabState)
        .findOneByOrFail({ diagramId });
      expect(state.epoch).toBe(1);
      const kept = new Y.Doc();
      Y.applyUpdate(kept, state.state);
      expect(kept.getText('code').toString()).toBe(a.code);
      // The very document the client holds: nothing left to exchange.
      expect(Y.decodeStateVector(Y.encodeStateVector(kept))).toEqual(
        Y.decodeStateVector(Y.encodeStateVector(a.doc)),
      );
      kept.destroy();
    });

    it('takes back what the database could not hold', async () => {
      const a = await join(alice);
      const b = await join(bob);
      a.type('  A -\u0000-> B\n');
      await waitFor(() => b.code.includes('A --> B'), 'the cleaned text');
      await waitFor(
        () => !a.code.includes('\u0000'),
        'the author to see it too',
      );
      expect((await alice.get(base()).expect(200)).body.code).toBe(
        `${CODE}  A --> B\n`,
      );
    });

    it('takes back a paste that would make the diagram larger than 1 MB', async () => {
      const a = await join(alice);
      const b = await join(bob);
      a.type('x'.repeat(1024 * 1024));
      await waitFor(() => a.code === CODE, 'the paste to be taken back');
      await settled();
      expect(b.code).toBe(CODE);
      expect((await stored()).code).toBe(CODE);
    });
  });

  // -----------------------------------------------------------------------------------
  describe('changes made through the REST API and MCP', () => {
    it('appear in front of everyone who is connected', async () => {
      const a = await join(alice);
      const viewer = await join(vera);
      const next = `${CODE}  Review --> Publish\n`;

      const updated = (
        await bob.patch(base(), { code: next, version: 1 }).expect(200)
      ).body;
      expect(updated.version).toBe(2);

      for (const client of [a, viewer]) {
        await waitFor(() => client.code === next, 'the REST change to arrive');
        expect(client.meta).toMatchObject({
          version: 2,
          savedHash: textHash(next),
        });
      }
    });

    it('made by an agent over MCP appear live too', async () => {
      const a = await join(alice);
      const key = await createApiKey(h.testApp, alice);
      let agent: McpTestClient | undefined;
      try {
        agent = await connectAgent(
          url.replace(/^ws/, 'http').replace('/ws/diagrams', '/mcp'),
          key.key,
        );
        const next = 'sequenceDiagram\n  Agent->>Alice: hello\n';
        const result = await agent.call('update_diagram', {
          id: diagramId,
          code: next,
          version: 1,
        });
        expect(result.isError).toBe(false);

        await waitFor(() => a.code === next, 'the agent’s change to arrive');
        expect(a.meta?.version).toBe(2);
      } finally {
        await agent?.close();
      }
    });

    it('lets an agent read what was typed a moment ago', async () => {
      const a = await join(alice);
      const key = await createApiKey(h.testApp, alice);
      a.type('  Review --> Publish\n');
      await waitFor(
        async () =>
          (await key.get(base()).expect(200)).body.code ===
          `${CODE}  Review --> Publish\n`,
        'the key to read the new text',
        1000,
      );
    });

    it('answer a write based on older text with a conflict, as ever', async () => {
      const a = await join(alice);
      a.type('  Review --> Publish\n');
      await waitFor(() => a.meta?.version === 2, 'the save');

      const stale = await bob.patch(base(), { code: 'pie\n', version: 1 });
      expect(stale.status).toBe(409);
      expect(stale.body).toMatchObject({
        code: 'version_conflict',
        currentVersion: 2,
      });
      await settled();
      expect(a.code).toBe(`${CODE}  Review --> Publish\n`);
    });

    it('carry a new title, theme and layout to everyone', async () => {
      const a = await join(alice);
      const b = await join(bob);
      await bob
        .patch(base(), { title: 'Launch plan v2', theme: 'forest' })
        .expect(200);
      await alice.patch(base(), { layout: 'dagre' }).expect(200);

      for (const client of [a, b]) {
        await waitFor(
          () => client.meta?.layout === 'dagre',
          'the new settings to arrive',
        );
        expect(client.meta).toMatchObject({
          title: 'Launch plan v2',
          theme: 'forest',
          layout: 'dagre',
          version: 1,
        });
      }
    });

    it('show a restored version to everyone', async () => {
      const a = await join(alice);
      a.type('  Review --> Publish\n');
      await alice.patch(base(), { checkpoint: true }).expect(200);
      const { items } = (await alice.get(`${base()}/versions`).expect(200))
        .body;
      const original = items.at(-1) as { id: string };

      await alice
        .post(`${base()}/versions/${original.id}/restore`, { version: 2 })
        .expect(200);

      await waitFor(() => a.code === CODE, 'the restored text to arrive');
      expect(a.meta?.version).toBe(3);
    });

    it('interleave with live typing, and neither is lost', async () => {
      const a = await join(alice);
      a.type('  Review --> Publish\n');
      await waitFor(() => a.meta?.version === 2, 'the save');

      // Bob's write goes in at the top, and Alice types on at the bottom
      // without waiting for his change to reach her tab.
      await bob
        .patch(base(), {
          code: `%% Bob\n${CODE}  Review --> Publish\n`,
          version: 2,
        })
        .expect(200);
      a.type('  Publish --> Done\n');

      const expected = `%% Bob\n${CODE}  Review --> Publish\n  Publish --> Done\n`;
      await waitFor(() => a.code === expected, 'both changes in the document');
      await waitFor(
        async () => (await stored()).code === expected,
        'both changes in the database',
      );
      expect((await stored()).version).toBe(4);
    });
  });

  // -----------------------------------------------------------------------------------
  describe('when access changes while connected', () => {
    it('reconnects an editor who was made a viewer — read-only', async () => {
      const a = await join(alice);
      const b = await join(bob);
      await alice
        .patch(`${base()}/collaborators/${bob.id}`, { role: 'viewer' })
        .expect(200);

      await shownOut(b, COLLAB_CLOSE.accessChanged);
      // The client comes back by itself, with the role it has now.
      await waitFor(() => b.provider.synced, 'the client to reconnect');
      b.type('SHOULD NOT ARRIVE\n', 0);
      a.type('  Review --> Publish\n');
      await waitFor(() => b.code.includes('Publish'), 'still reading along');
      await settled();
      expect(a.code).toBe(`${CODE}  Review --> Publish\n`);
      expect(a.closes).toHaveLength(0);
    });

    it('lets a viewer who was made an editor type after reconnecting', async () => {
      const a = await join(alice);
      const v = await join(vera);
      await alice
        .patch(`${base()}/collaborators/${vera.id}`, { role: 'editor' })
        .expect(200);

      await shownOut(v, COLLAB_CLOSE.accessChanged);
      await waitFor(() => v.provider.synced, 'the client to reconnect');
      v.type('%% Vera was here\n', 0);
      await waitFor(() => a.code.startsWith('%% Vera'), 'her edit to arrive');
    });

    it('shows out a collaborator who was removed', async () => {
      const a = await join(alice);
      const b = await join(bob);
      await alice.delete(`${base()}/collaborators/${bob.id}`).expect(204);

      await shownOut(b, COLLAB_CLOSE.forbidden);
      // Final: the client does not come back.
      await settled();
      expect(b.provider.wsconnected).toBe(false);
      expect(await knock(room(), browserHeaders(bob.jar))).toMatchObject({
        kind: 'closed',
        code: COLLAB_CLOSE.gone,
        received: 0,
      });
      expect(a.closes).toHaveLength(0);
    });

    it('shows out whoever came in by a link, the moment it is revoked', async () => {
      const link = (
        await alice
          .post(`${base()}/share-links`, { role: 'editor' })
          .expect(201)
      ).body;
      await mallory.post(`/api/v1/shared/${link.token}/join`).expect(200);
      const a = await join(alice);
      const guest = await join(mallory);
      guest.type('%% guest\n', 0);
      await waitFor(() => a.code.startsWith('%% guest'), 'the guest’s edit');

      await alice.delete(`${base()}/share-links/${link.id}`).expect(204);

      await shownOut(guest, COLLAB_CLOSE.forbidden);
      // What they typed while they were welcome is kept.
      expect((await alice.get(base()).expect(200)).body.code).toBe(
        `%% guest\n${CODE}`,
      );
    });

    it('shows out whoever came in by a link once it has expired', async () => {
      const link = (
        await alice
          .post(`${base()}/share-links`, { role: 'viewer' })
          .expect(201)
      ).body;
      await mallory.post(`/api/v1/shared/${link.token}/join`).expect(200);
      const guest = await join(mallory);

      // Nothing announces an expiry: the periodic check finds it.
      await h.testApp.dataSource.query(
        `UPDATE share_links SET expires_at = now() - interval '1 second' WHERE id = $1`,
        [link.id],
      );
      await collab().checkAll();

      await shownOut(guest, COLLAB_CLOSE.forbidden);
    });

    it('shows out a session that signed out', async () => {
      const a = await join(alice);
      const b = await join(bob);
      await bob.post('/api/auth/logout').expect(204);
      await collab().checkAll();

      await shownOut(b, COLLAB_CLOSE.unauthenticated);
      expect(a.closes).toHaveLength(0);
    });

    it('shows everyone out when the diagram goes to the trash', async () => {
      const a = await join(alice);
      const b = await join(bob);
      a.type('  Review --> Publish\n');
      await waitFor(() => b.code.includes('Publish'), 'the edit to arrive');
      await alice.delete(base()).expect(204);

      await shownOut(a, COLLAB_CLOSE.gone);
      await shownOut(b, COLLAB_CLOSE.gone);
      // Trashing saved what had been typed.
      expect((await stored()).code).toBe(`${CODE}  Review --> Publish\n`);
    });

    it('shows everyone out when the diagram’s folder is deleted', async () => {
      const folderId = (
        await alice.post('/api/v1/folders', { name: 'Plans' }).expect(201)
      ).body.id;
      await alice.post(`${base()}/move`, { folderId }).expect(200);
      const b = await join(bob);

      await alice.delete(`/api/v1/folders/${folderId}`).expect(200);

      await shownOut(b, COLLAB_CLOSE.gone);
    });

    it('shows everyone out when the owner deletes their account', async () => {
      const a = await join(alice);
      const b = await join(bob);
      const elsewhere = (
        await bob.post('/api/v1/diagrams', { title: 'Bob’s', code: 'pie\n' })
      ).body.id;
      await bob
        .post(`${base(elsewhere)}/collaborators`, {
          email: alice.email,
          role: 'editor',
        })
        .expect(201);
      const guestOfBob = await join(alice, elsewhere);

      await alice.delete('/api/v1/me').expect(204);

      // Her diagram is gone for Bob; her own tabs are signed out everywhere.
      await shownOut(b, COLLAB_CLOSE.gone);
      await waitFor(() => a.closes.length > 0, 'her own tab to close');
      await shownOut(guestOfBob, COLLAB_CLOSE.unauthenticated);
    });
  });

  // -----------------------------------------------------------------------------------
  describe('presence', () => {
    it('shows who is here, as the server knows them', async () => {
      const a = await join(alice);
      const b = await join(bob);
      const v = await join(vera);

      await waitFor(() => a.others.length === 2, 'Alice to see the others');
      const seen = a.others
        .map((other) => other.user)
        .sort((x, y) => x.name.localeCompare(y.name));
      expect(seen).toEqual([
        expect.objectContaining({ id: bob.id, name: 'Bob', canEdit: true }),
        expect.objectContaining({ id: vera.id, name: 'Vera', canEdit: false }),
      ]);
      expect(seen[0].color).toMatch(/^hsl\(/);
      await waitFor(() => b.others.length === 2, 'Bob to see the others');
      await waitFor(() => v.others.length === 2, 'Vera to see the others');
    });

    it('does not believe a client about who it is', async () => {
      const a = await join(alice);
      const impostor = await join(bob);
      impostor.announce({
        user: { id: alice.id, name: 'Alice', canEdit: true, color: '#000' },
        admin: true,
      });
      await waitFor(() => a.others.length === 1, 'the presence to arrive');
      await settled();

      expect(a.others[0].user).toMatchObject({ id: bob.id, name: 'Bob' });
      expect(a.others[0]).not.toHaveProperty('admin');
    });

    it('passes on where an editor’s cursor is', async () => {
      const a = await join(alice);
      const b = await join(bob);
      // Exactly what the editor binding publishes.
      const at = JSON.parse(
        JSON.stringify(Y.createRelativePositionFromTypeIndex(b.text, 5)),
      );
      b.announce({ cursor: { anchor: at, head: at } });

      await waitFor(
        () => a.others[0]?.cursor !== undefined,
        'the cursor to arrive',
      );
      expect(a.others[0].cursor).toEqual({ anchor: at, head: at });
    });

    it('does not let anyone replace or remove somebody else’s presence', async () => {
      const a = await join(alice);
      const b = await join(bob);
      const watcher = await join(vera);
      await waitFor(() => watcher.others.length === 2, 'everyone to show');

      // Bob forges presence updates under Alice's client id.
      const forged = (state: unknown, clock: number) => {
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, 1);
        encoding.writeVarUint8Array(
          encoder,
          encodeAwarenessEntries([{ clientId: a.doc.clientID, clock, state }]),
        );
        b.provider.ws?.send(encoding.toUint8Array(encoder));
      };
      forged({ user: { name: 'Mallory' } }, 1_000_000);
      forged(null, 1_000_001);
      await settled();

      const alices = watcher.others.filter(
        (other) => other.clientId === a.doc.clientID,
      );
      expect(alices.map((other) => (other.user as CollabUser).name)).toEqual([
        'Alice',
      ]);
    });

    it('shows somebody again after their connection dropped and came back', async () => {
      const a = await join(alice);
      const b = await join(bob);
      await waitFor(() => b.others.length === 1, 'Alice to show');
      // Where her cursor is changes while she is away, as it would.
      const at = (index: number) =>
        JSON.parse(
          JSON.stringify(Y.createRelativePositionFromTypeIndex(a.text, index)),
        );
      a.announce({ cursor: { anchor: at(1), head: at(1) } });
      await waitFor(() => b.others[0]?.cursor !== undefined, 'her cursor');

      // The network drops under her: no goodbye.
      a.provider.ws?.close();
      (a.provider.ws as unknown as { terminate(): void } | null)?.terminate();
      await waitFor(() => b.others.length === 0, 'Alice to disappear');
      a.announce({ cursor: { anchor: at(4), head: at(4) } });

      await waitFor(() => a.provider.synced, 'her tab to reconnect');
      await waitFor(() => b.others.length === 1, 'Alice to show again');
      expect(b.others[0].user).toMatchObject({ id: alice.id, name: 'Alice' });
      await waitFor(() => a.others.length === 1, 'Bob to show for her');
    });

    it('removes people when they leave', async () => {
      const a = await join(alice);
      const b = await join(bob);
      await waitFor(() => a.others.length === 1, 'Bob to show');
      b.close();
      await waitFor(() => a.others.length === 0, 'Bob to disappear');
    });
  });

  // -----------------------------------------------------------------------------------
  describe('limits', () => {
    it('shows out a client holding a document the server has since rebuilt', async () => {
      const a = await join(alice);
      expect(a.meta?.epoch).toBe(1);

      const current = new LiveClient(url, alice.jar, diagramId, {
        params: { epoch: '1' },
      });
      clients.push(current);
      await current.synced();

      const stale = new LiveClient(url, alice.jar, diagramId, {
        params: { epoch: '7' },
      });
      clients.push(stale);
      await shownOut(stale, COLLAB_CLOSE.reset);
      expect(stale.provider.synced).toBe(false);
    });

    it('stops somebody who keeps opening connections', async () => {
      // 120 a minute is far more than a tab on a bad network needs.
      for (let attempt = 0; attempt < 120; attempt++) {
        const answer = await knock(room(), browserHeaders(alice.jar), 0);
        if (answer.kind !== 'open') {
          throw new Error(`Connection ${attempt + 1} was turned away`);
        }
        const closed = new Promise((resolve) =>
          answer.socket.once('close', resolve),
        );
        answer.socket.close();
        await closed;
      }
      expect(await knock(room(), browserHeaders(alice.jar))).toMatchObject({
        kind: 'closed',
        code: COLLAB_CLOSE.overloaded,
        received: 0,
      });
      // Other people are not held back by it.
      await join(bob);
    });

    it('closes a connection that sends something that is not the protocol', async () => {
      const answer = await knock(room(), browserHeaders(alice.jar));
      if (answer.kind !== 'open') throw new Error('Expected to be let in');
      const closed = new Promise<number>((resolve) =>
        answer.socket.on('close', (code) => resolve(code)),
      );
      answer.socket.send('hello');
      expect(await closed).toBe(1007);
    });
  });
});

/**
 * Settings are read from the environment when the application starts, so
 * these tests get an application of their own.
 */
describe('Live collaboration: settings (e2e)', () => {
  let h: Harness;
  let url: string;

  beforeAll(async () => {
    h = await createHarness({
      COLLAB_MAX_CONNECTIONS_PER_USER: '2',
      COLLAB_MAX_CONNECTIONS: '3',
      // Saving by itself is a minute away: only asking can trigger it.
      COLLAB_SAVE_DELAY_MS: '60000',
      COLLAB_SAVE_MAX_WAIT_MS: '60000',
    });
    url = await liveUrl(h.testApp);
  });
  afterAll(() => h.close());
  beforeEach(() => h.testApp.resetDatabase());

  it('saves what was typed as soon as somebody asks for the diagram', async () => {
    const alice = await h.user('Alice');
    const id = (
      await alice.post('/api/v1/diagrams', { title: 'Mine', code: 'pie\n' })
    ).body.id;
    const typing = new LiveClient(url, alice.jar, id);
    const watching = new LiveClient(url, alice.jar, id);
    try {
      await typing.synced();
      await watching.synced();
      typing.type('  "a": 1\n');
      // Once another tab has it, the server has it — but, with saving a
      // minute away, the database does not.
      await waitFor(() => watching.code === typing.code, 'the edit to arrive');
      const row = () =>
        h.testApp.dataSource.getRepository(Diagram).findOneByOrFail({ id });
      expect((await row()).code).toBe('pie\n');

      const read = (await alice.get(`/api/v1/diagrams/${id}`).expect(200)).body;
      expect(read).toMatchObject({ code: 'pie\n  "a": 1\n', version: 2 });
      expect((await row()).code).toBe('pie\n  "a": 1\n');
    } finally {
      typing.close();
      watching.close();
    }
  });

  it('lists and searches with what was typed a moment ago', async () => {
    const alice = await h.user('Alice');
    const id = (
      await alice.post('/api/v1/diagrams', { title: 'Mine', code: 'pie\n' })
    ).body.id;
    const typing = new LiveClient(url, alice.jar, id);
    const watching = new LiveClient(url, alice.jar, id);
    try {
      await typing.synced();
      await watching.synced();
      typing.type('  "zebra crossings": 7\n');
      await waitFor(() => watching.code === typing.code, 'the edit to arrive');

      const found = (
        await alice.get('/api/v1/diagrams?search=zebra').expect(200)
      ).body;
      expect(found.items).toHaveLength(1);
      expect(found.items[0]).toMatchObject({ id, version: 2 });
      expect(found.items[0].excerpt).toContain('zebra crossings');
    } finally {
      typing.close();
      watching.close();
    }
  });

  it('holds each person, and the server as a whole, to a number of connections', async () => {
    const alice = await h.user('Alice');
    const bob = await h.user('Bob');
    const ids: string[] = [];
    for (const user of [alice, bob]) {
      ids.push(
        (await user.post('/api/v1/diagrams', { title: 'Mine', code: 'pie\n' }))
          .body.id,
      );
    }
    const clients: LiveClient[] = [];
    const open = async (user: TestUser, id: string) => {
      const client = new LiveClient(url, user.jar, id);
      clients.push(client);
      return client.synced();
    };
    try {
      await open(alice, ids[0]);
      await open(alice, ids[0]);
      // A third for Alice is one too many for her…
      expect(
        await knock(`${url}/${ids[0]}`, browserHeaders(alice.jar)),
      ).toMatchObject({ kind: 'closed', code: COLLAB_CLOSE.overloaded });

      // …a first for Bob is fine, and fills the server…
      const bobs = await open(bob, ids[1]);
      expect(
        await knock(`${url}/${ids[1]}`, browserHeaders(bob.jar)),
      ).toMatchObject({ kind: 'closed', code: COLLAB_CLOSE.overloaded });

      // …until somebody leaves.
      bobs.close();
      await waitFor(
        () => h.testApp.app.get(CollabService).openConnections === 2,
        'the connection to be counted out',
      );
      await open(bob, ids[1]);
    } finally {
      for (const client of clients) client.close();
    }
  });
});

/**
 * Stopping the server must not cost anyone their last keystrokes — nor
 * hang because of connections that never end by themselves.
 */
describe('Live collaboration: shutting down (e2e)', () => {
  it('saves what was typed and lets everyone go', async () => {
    const h = await createHarness({
      COLLAB_SAVE_DELAY_MS: '60000',
      COLLAB_SAVE_MAX_WAIT_MS: '60000',
    });
    await h.testApp.resetDatabase();
    const url = await liveUrl(h.testApp);
    const alice = await h.user('Alice');
    const id = (
      await alice.post('/api/v1/diagrams', { title: 'Mine', code: 'pie\n' })
    ).body.id;
    const typing = new LiveClient(url, alice.jar, id);
    const watching = new LiveClient(url, alice.jar, id);
    let again: Harness | undefined;
    try {
      await typing.synced();
      await watching.synced();
      typing.type('  "typed just before the restart": 1\n');
      await waitFor(() => watching.code === typing.code, 'the edit to arrive');

      // With two tabs connected — and a save that is a minute away.
      await h.close();

      for (const client of [typing, watching]) {
        await waitFor(() => client.closes.length > 0, 'the tab to be let go');
        // "Going away": a close the client reconnects after, by itself.
        expect(client.closes[0].code).toBe(1001);
      }
      typing.close();
      watching.close();

      // The next server to start finds everything.
      again = await createHarness();
      const row = await again.testApp.dataSource
        .getRepository(Diagram)
        .findOneByOrFail({ id });
      expect(row.code).toBe('pie\n  "typed just before the restart": 1\n');
      expect(row.version).toBe(2);
    } finally {
      typing.close();
      watching.close();
      await again?.close();
    }
  });
});
