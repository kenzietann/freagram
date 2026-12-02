import request from 'supertest';
import {
  Collaborator,
  Diagram,
  DiagramInvitation,
  ShareLink,
  ShareLinkMember,
} from '../src/database/entities';
import { SharingService } from '../src/sharing/sharing.service';
import { as, signIn } from './support/auth-helpers';
import { type Harness, type TestUser, createHarness } from './support/harness';
import { TEST_APP_URL } from './support/test-env';

const CODE = 'flowchart TD\n  Draft --> Review --> Publish\n';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Sharing is the one sanctioned way across the wall between users (see
 * isolation.e2e-spec.ts). These tests pin down exactly how wide each door
 * opens — and that it shuts again.
 *
 * Alice owns the diagram. Bob is invited. Carol holds links. Mallory is a
 * signed-in stranger.
 */
describe('Sharing (e2e)', () => {
  let h: Harness;
  let alice: TestUser;
  let bob: TestUser;
  let mallory: TestUser;
  let diagramId: string;
  let folderId: string;

  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(() => h.close());

  beforeEach(async () => {
    await h.testApp.resetDatabase();
    alice = await h.user('Alice');
    bob = await h.user('Bob');
    mallory = await h.user('Mallory');
    folderId = (await alice.post('/api/v1/folders', { name: 'Plans' })).body.id;
    diagramId = (
      await alice.post('/api/v1/diagrams', {
        title: 'Launch plan',
        code: CODE,
        folderId,
      })
    ).body.id;
    await alice
      .patch(`/api/v1/diagrams/${diagramId}`, { isFavorite: true })
      .expect(200);
  });

  const anonymous = () => request(h.testApp.app.getHttpServer());
  const repo = <T extends object>(entity: new () => T) =>
    h.testApp.dataSource.getRepository(entity);
  const base = () => `/api/v1/diagrams/${diagramId}`;

  const invite = (email: string, role: 'viewer' | 'editor') =>
    alice.post(`${base()}/collaborators`, { email, role });

  async function createLink(
    role: 'viewer' | 'editor',
    expiresAt?: string,
  ): Promise<{ id: string; token: string; url: string }> {
    const response = await alice
      .post(`${base()}/share-links`, { role, expiresAt })
      .expect(201);
    return response.body;
  }

  // --- Collaborators --------------------------------------------------------------
  describe('inviting someone who has an account', () => {
    it('gives them access straight away, with the chosen role', async () => {
      await bob.get(base()).expect(404);

      // The same answer as for an address without an account: inviting
      // cannot be used to find out who uses Freagram.
      const response = await invite(bob.email, 'viewer').expect(201);
      expect(response.body).toMatchObject({
        kind: 'invitation',
        invitation: { email: bob.email, role: 'viewer' },
      });
      expect(JSON.stringify(response.body)).not.toContain('Bob');

      const diagram = (await bob.get(base()).expect(200)).body;
      expect(diagram).toMatchObject({
        id: diagramId,
        title: 'Launch plan',
        code: CODE,
        role: 'viewer',
        ownerId: alice.id,
        ownerName: 'Alice',
      });

      // Opening it made Bob a collaborator: now Alice sees who he is.
      const sharing = (await alice.get(`${base()}/sharing`).expect(200)).body;
      expect(sharing.invitations).toEqual([]);
      expect(sharing.collaborators).toEqual([
        expect.objectContaining({
          userId: bob.id,
          name: 'Bob',
          role: 'viewer',
        }),
      ]);
    });

    it("does not reveal the owner's folder or star", async () => {
      await invite(bob.email, 'editor').expect(201);
      const diagram = (await bob.get(base()).expect(200)).body;
      expect(diagram.folderId).toBeNull();
      expect(diagram.isFavorite).toBe(false);
      // The owner still sees them.
      const own = (await alice.get(base()).expect(200)).body;
      expect(own).toMatchObject({ folderId, isFavorite: true, role: 'owner' });
    });

    it('matches the address regardless of case and surrounding spaces', async () => {
      const response = await invite(
        `  ${bob.email.toUpperCase()} `,
        'editor',
      ).expect(201);
      expect(response.body.kind).toBe('invitation');
      expect(response.body.invitation.email).toBe(bob.email);
      await bob.get(base()).expect(200);
    });

    it('changes the role when the same person is invited again', async () => {
      await invite(bob.email, 'viewer').expect(201);
      await invite(bob.email, 'editor').expect(201);
      expect((await bob.get(base())).body.role).toBe('editor');
      expect(await repo(Collaborator).countBy({ diagramId })).toBe(1);
      // Once he is a collaborator, inviting again still changes the role.
      const again = await invite(bob.email, 'viewer').expect(201);
      expect(again.body.kind).toBe('collaborator');
      expect((await bob.get(base())).body.role).toBe('viewer');
    });

    it('cannot be used to flood or phish an inbox', async () => {
      await alice
        .patch(base(), { title: 'SECURITY ALERT: verify at evil.example' })
        .expect(200);
      const target = `outside-${Date.now()}@example.com`;
      for (let i = 0; i < 10; i++) {
        await invite(target, i % 2 ? 'editor' : 'viewer').expect(201);
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
      const mails = (await (
        await fetch(
          `${h.oauth.url}/resend/emails?to=${encodeURIComponent(target)}`,
        )
      ).json()) as Array<{ subject: string; text: string }>;
      expect(mails).toHaveLength(1);
      // What the sharer typed stays out of the subject, and is said to be theirs.
      expect(mails[0].subject).toBe(
        'A diagram was shared with you on Freagram',
      );
      expect(mails[0].text).toContain(
        'written by the person who shared the diagram',
      );
    });

    it('refuses to invite the owner, and nonsense', async () => {
      const own = await invite(alice.email, 'editor').expect(400);
      expect(own.body.code).toBe('cannot_invite_owner');

      await invite('not-an-email', 'viewer').expect(400);
      await invite('', 'viewer').expect(400);
      await alice
        .post(`${base()}/collaborators`, { email: bob.email, role: 'owner' })
        .expect(400);
      await alice
        .post(`${base()}/collaborators`, { email: bob.email })
        .expect(400);
      expect(await repo(Collaborator).count()).toBe(0);
      expect(await repo(DiagramInvitation).count()).toBe(0);
    });
  });

  describe('a viewer', () => {
    beforeEach(async () => {
      await invite(bob.email, 'viewer').expect(201);
    });

    it.each([
      ['rename it', 'patch', '', { title: 'Mine now' }],
      ['change its code', 'patch', '', { code: 'pie\n', version: 1 }],
      ['restyle it', 'patch', '', { theme: 'dark' }],
      ['star it', 'patch', '', { isFavorite: true }],
      ['move it', 'post', '/move', { folderId: null }],
      ['trash it', 'delete', '', undefined],
      ['permanently delete it', 'delete', '?permanent=true', undefined],
      ['restore it', 'post', '/restore', undefined],
      ['read its history', 'get', '/versions', undefined],
      ['see who it is shared with', 'get', '/sharing', undefined],
      [
        'invite others',
        'post',
        '/collaborators',
        { email: 'x@example.com', role: 'viewer' },
      ],
      ['list its links', 'get', '/share-links', undefined],
      ['create a link', 'post', '/share-links', { role: 'viewer' }],
    ] as const)('cannot %s', async (_label, method, suffix, body) => {
      const path = `${base()}${suffix}`;
      const response =
        method === 'delete' || method === 'get'
          ? await bob[method](path)
          : await bob[method](path, body);
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('insufficient_access');

      const diagram = await repo(Diagram).findOneOrFail({
        where: { id: diagramId },
        withDeleted: true,
      });
      expect(diagram).toMatchObject({
        title: 'Launch plan',
        code: CODE,
        theme: 'default',
        folderId,
        isFavorite: true,
        deletedAt: null,
      });
    });

    it('can copy it into their own space', async () => {
      const copy = (await bob.post(`${base()}/duplicate`).expect(201)).body;
      expect(copy).toMatchObject({
        title: 'Launch plan (copy)',
        code: CODE,
        ownerId: bob.id,
        ownerName: 'Bob',
        role: 'owner',
        // Not in Alice's folder: a copy starts at the top level.
        folderId: null,
      });
      // The copy is Bob's alone.
      await alice.get(`/api/v1/diagrams/${copy.id}`).expect(404);
    });
  });

  describe('an editor', () => {
    beforeEach(async () => {
      await invite(bob.email, 'editor').expect(201);
    });

    it('can change the title, the code and the look', async () => {
      const updated = (
        await bob
          .patch(base(), {
            title: 'Launch plan v2',
            code: 'flowchart LR\n  A --> B\n',
            theme: 'forest',
            version: 1,
          })
          .expect(200)
      ).body;
      expect(updated).toMatchObject({
        title: 'Launch plan v2',
        theme: 'forest',
        version: 2,
        role: 'editor',
        ownerName: 'Alice',
        folderId: null,
      });
      expect((await alice.get(base())).body).toMatchObject({
        title: 'Launch plan v2',
        version: 2,
        folderId,
      });
    });

    it('is credited in the history and can restore a version', async () => {
      await bob
        .patch(base(), { code: 'flowchart LR\n  A --> B\n', version: 1 })
        .expect(200);
      const history = (await bob.get(`${base()}/versions`).expect(200)).body;
      expect(
        history.items.map((item: { authorName: string }) => item.authorName),
      ).toEqual(['Bob', 'Alice']);

      const first = history.items[1].id;
      const restored = (
        await bob.post(`${base()}/versions/${first}/restore`, {}).expect(200)
      ).body;
      expect(restored).toMatchObject({ code: CODE, version: 3 });
    });

    it.each([
      ['star it', 'patch', '', { isFavorite: false }],
      ['move it', 'post', '/move', { folderId: null }],
      ['trash it', 'delete', '', undefined],
      ['see who it is shared with', 'get', '/sharing', undefined],
      [
        'invite others',
        'post',
        '/collaborators',
        { email: 'x@example.com', role: 'editor' },
      ],
      ['create a link', 'post', '/share-links', { role: 'editor' }],
    ] as const)('still cannot %s', async (_label, method, suffix, body) => {
      const path = `${base()}${suffix}`;
      const response =
        method === 'delete' || method === 'get'
          ? await bob[method](path)
          : await bob[method](path, body);
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('insufficient_access');
    });

    it("cannot file the diagram in one of the owner's folders or their own", async () => {
      const own = (await bob.post('/api/v1/folders', { name: 'Bob' })).body;
      await bob.patch(base(), { folderId: own.id }).expect(403);
      await bob.post(`${base()}/move`, { folderId: own.id }).expect(403);
      expect(
        (await repo(Diagram).findOneByOrFail({ id: diagramId })).folderId,
      ).toBe(folderId);
    });
  });

  describe('changing and ending access', () => {
    it('applies a role change immediately', async () => {
      await invite(bob.email, 'viewer').expect(201);
      await bob.patch(base(), { title: 'Nope' }).expect(403);

      const changed = await alice
        .patch(`${base()}/collaborators/${bob.id}`, { role: 'editor' })
        .expect(200);
      expect(changed.body).toMatchObject({ userId: bob.id, role: 'editor' });
      await bob.patch(base(), { title: 'Yes' }).expect(200);

      await alice
        .patch(`${base()}/collaborators/${bob.id}`, { role: 'viewer' })
        .expect(200);
      await bob.patch(base(), { title: 'Nope again' }).expect(403);
    });

    it('closes the door when the owner removes someone', async () => {
      await invite(bob.email, 'editor').expect(201);
      await bob.get(base()).expect(200);
      await alice.delete(`${base()}/collaborators/${bob.id}`).expect(204);

      const response = await bob.get(base()).expect(404);
      expect(response.body.code).toBe('diagram_not_found');
      await bob.patch(base(), { title: 'Still here?' }).expect(404);
      expect((await bob.get('/api/v1/diagrams?shared=true')).body.total).toBe(
        0,
      );

      // Removing someone who has no access is an error, not a silent no-op.
      const again = await alice
        .delete(`${base()}/collaborators/${bob.id}`)
        .expect(404);
      expect(again.body.code).toBe('collaborator_not_found');
      await alice
        .patch(`${base()}/collaborators/${mallory.id}`, { role: 'editor' })
        .expect(404);
    });

    it('lets a collaborator leave, but nobody remove somebody else', async () => {
      await invite(bob.email, 'editor').expect(201);
      const carol = await h.user('Carol');
      await invite(carol.email, 'viewer').expect(201);

      // Bob cannot throw Carol out…
      await bob.delete(`${base()}/collaborators/${carol.id}`).expect(403);
      await carol.get(base()).expect(200);
      // …but can walk out himself.
      await bob.delete(`${base()}/collaborators/me`).expect(204);
      await bob.get(base()).expect(404);
      await carol.get(base()).expect(200);

      const stuck = await alice
        .delete(`${base()}/collaborators/me`)
        .expect(400);
      expect(stuck.body.code).toBe('owner_cannot_leave');
      await alice.delete(`${base()}/collaborators/not-a-uuid`).expect(400);
    });

    it('hides the diagram from collaborators while it is in the trash', async () => {
      await invite(bob.email, 'editor').expect(201);
      await alice.delete(base()).expect(204);

      await bob.get(base()).expect(404);
      await bob.patch(base(), { title: 'x' }).expect(404);
      expect((await bob.get('/api/v1/diagrams?shared=true')).body.total).toBe(
        0,
      );
      // Sharing is not managed from the trash either.
      await alice.get(`${base()}/sharing`).expect(404);

      await alice.post(`${base()}/restore`).expect(200);
      expect((await bob.get(base()).expect(200)).body.role).toBe('editor');
    });

    it('forgets a collaborator whose account is deleted', async () => {
      await invite(bob.email, 'editor').expect(201);
      await bob.delete('/api/v1/me').expect(204);
      expect(await repo(Collaborator).count()).toBe(0);
      const sharing = (await alice.get(`${base()}/sharing`).expect(200)).body;
      expect(sharing.collaborators).toEqual([]);
    });

    it("removes the owner's diagrams from everyone when the owner leaves Freagram", async () => {
      await invite(bob.email, 'editor').expect(201);
      await createLink('viewer');
      await alice.delete('/api/v1/me').expect(204);

      await bob.get(base()).expect(404);
      expect(await repo(Collaborator).count()).toBe(0);
      expect(await repo(ShareLink).count()).toBe(0);
    });
  });

  describe('inviting an address nobody has signed in with', () => {
    const NEWCOMER = 'dave@newcomer.example';

    it('keeps an invitation that turns into access on their first sign-in', async () => {
      const response = await invite(NEWCOMER, 'editor').expect(201);
      expect(response.body).toEqual({
        kind: 'invitation',
        invitation: {
          id: expect.any(String),
          email: NEWCOMER,
          role: 'editor',
          createdAt: expect.any(String),
        },
      });
      expect(await repo(Collaborator).count()).toBe(0);

      const dave = await h.user('Dave', 'github', { email: NEWCOMER });
      // Signing in alone tells Alice nothing: the invitation still waits…
      expect(await repo(Collaborator).count()).toBe(0);
      expect(
        (await alice.get(`${base()}/sharing`)).body.invitations,
      ).toHaveLength(1);
      // …until Dave opens the diagram.
      expect((await dave.get(base()).expect(200)).body.role).toBe('editor');
      expect(await repo(DiagramInvitation).count()).toBe(0);

      const sharing = (await alice.get(`${base()}/sharing`)).body;
      expect(sharing.invitations).toEqual([]);
      expect(sharing.collaborators).toEqual([
        expect.objectContaining({
          userId: dave.id,
          name: 'Dave',
          email: NEWCOMER,
          role: 'editor',
        }),
      ]);
    });

    it('updates, lists and cancels a pending invitation', async () => {
      const { invitation } = (await invite(NEWCOMER, 'viewer').expect(201))
        .body;
      // Inviting again does not duplicate it.
      await invite(NEWCOMER.toUpperCase(), 'viewer').expect(201);
      expect(await repo(DiagramInvitation).count()).toBe(1);

      const changed = await alice
        .patch(`${base()}/invitations/${invitation.id}`, { role: 'editor' })
        .expect(200);
      expect(changed.body).toMatchObject({ id: invitation.id, role: 'editor' });
      expect((await alice.get(`${base()}/sharing`)).body.invitations).toEqual([
        expect.objectContaining({ email: NEWCOMER, role: 'editor' }),
      ]);

      await alice.delete(`${base()}/invitations/${invitation.id}`).expect(204);
      await alice.delete(`${base()}/invitations/${invitation.id}`).expect(404);

      // Cancelled means cancelled: signing up later gives nothing.
      const dave = await h.user('Dave', 'google', { email: NEWCOMER });
      await dave.get(base()).expect(404);
    });

    it('is not handed to someone who cannot prove the address is theirs', async () => {
      await invite(NEWCOMER, 'editor').expect(201);
      // The provider says the address is unverified: no account, no access.
      const attempt = await signIn(h.testApp, 'github', {
        sub: 'github-impostor',
        email: NEWCOMER,
        name: 'Impostor',
        emailVerified: false,
      });
      expect(attempt.landedOn).toContain('error=email_unverified');
      expect(await repo(DiagramInvitation).count()).toBe(1);
      expect(await repo(Collaborator).count()).toBe(0);
    });

    it('is claimed when an existing user connects a provider with that address', async () => {
      await invite(NEWCOMER, 'viewer').expect(201);
      await bob.get(base()).expect(404);

      const linked = await signIn(
        h.testApp,
        'github',
        { sub: 'github-bob', email: NEWCOMER, name: 'Bob' },
        { jar: bob.jar, link: true },
      );
      expect(linked.landedOn).toBe('/settings/accounts?connected=github');

      expect((await bob.get(base()).expect(200)).body.role).toBe('viewer');
      // The owner sees the address they invited, not Bob's main one.
      const sharing = (await alice.get(`${base()}/sharing`)).body;
      expect(sharing.collaborators).toEqual([
        expect.objectContaining({ userId: bob.id, email: NEWCOMER }),
      ]);
      expect(JSON.stringify(sharing)).not.toContain(bob.email);
    });

    it('finds an account by an address of a connected provider', async () => {
      await signIn(
        h.testApp,
        'github',
        { sub: 'github-bob', email: 'bob@work.example', name: 'Bob' },
        { jar: bob.jar, link: true },
      );
      const response = await invite('bob@work.example', 'editor').expect(201);
      expect(response.body.kind).toBe('invitation');
      expect((await bob.get(base()).expect(200)).body.role).toBe('editor');
      const sharing = (await alice.get(`${base()}/sharing`)).body;
      expect(sharing.collaborators).toEqual([
        expect.objectContaining({ userId: bob.id, email: 'bob@work.example' }),
      ]);
    });

    it('keeps the stronger role when an invitation meets existing access', async () => {
      const second = (await alice.post('/api/v1/diagrams', { title: 'Second' }))
        .body.id;
      await invite(NEWCOMER, 'viewer').expect(201);
      await alice
        .post(`/api/v1/diagrams/${second}/collaborators`, {
          email: NEWCOMER,
          role: 'editor',
        })
        .expect(201);

      const dave = await h.user('Dave', 'google', { email: NEWCOMER });
      const shared = (await dave.get('/api/v1/diagrams?shared=true&sort=title'))
        .body;
      expect(
        shared.items.map((item: { title: string; role: string }) => [
          item.title,
          item.role,
        ]),
      ).toEqual([
        ['Launch plan', 'viewer'],
        ['Second', 'editor'],
      ]);
    });
  });

  describe('the "shared with me" list', () => {
    it('lists what was shared, separately from what is owned', async () => {
      const bobsOwn = (await bob.post('/api/v1/diagrams', { title: 'Bob own' }))
        .body.id;
      await invite(bob.email, 'editor').expect(201);

      const shared = (await bob.get('/api/v1/diagrams?shared=true').expect(200))
        .body;
      expect(shared.total).toBe(1);
      expect(shared.items[0]).toMatchObject({
        id: diagramId,
        title: 'Launch plan',
        role: 'editor',
        ownerId: alice.id,
        ownerName: 'Alice',
        folderId: null,
        isFavorite: false,
      });
      expect(shared.items[0]).not.toHaveProperty('code');

      const own = (await bob.get('/api/v1/diagrams').expect(200)).body;
      expect(own.items.map((item: { id: string }) => item.id)).toEqual([
        bobsOwn,
      ]);
      expect(own.items[0]).toMatchObject({ role: 'owner', ownerName: 'Bob' });

      // The owner's own lists are unaffected by sharing.
      expect((await alice.get('/api/v1/diagrams?shared=true')).body.total).toBe(
        0,
      );
      expect(
        (await mallory.get('/api/v1/diagrams?shared=true')).body.total,
      ).toBe(0);
    });

    it('can be searched, sorted and paged', async () => {
      for (const title of ['Beta', 'Alpha', 'Gamma']) {
        const id = (
          await alice.post('/api/v1/diagrams', {
            title,
            code: `flowchart TD\n  ${title}Node\n`,
          })
        ).body.id;
        await alice
          .post(`/api/v1/diagrams/${id}/collaborators`, {
            email: bob.email,
            role: 'viewer',
          })
          .expect(201);
      }
      const titles = async (query: string) =>
        (await bob.get(`/api/v1/diagrams?shared=true&${query}`)).body.items.map(
          (item: { title: string }) => item.title,
        );

      expect(await titles('sort=title')).toEqual(['Alpha', 'Beta', 'Gamma']);
      expect(await titles('search=GammaNode')).toEqual(['Gamma']);
      expect(await titles('sort=title&pageSize=2&page=2')).toEqual(['Gamma']);
      const paged = (
        await bob.get('/api/v1/diagrams?shared=true&pageSize=2').expect(200)
      ).body;
      expect(paged).toMatchObject({ total: 3, page: 1, pageSize: 2 });
    });

    it.each(['folderId=root', 'favorite=true', 'trashed=true'])(
      'rejects the owner-only filter %s',
      async (filter) => {
        const response = await bob
          .get(`/api/v1/diagrams?shared=true&${filter}`)
          .expect(400);
        expect(response.body.code).toBe('invalid_query');
      },
    );
  });

  describe('the sharing overview', () => {
    it('shows the owner everything in one call', async () => {
      await invite(bob.email, 'viewer').expect(201);
      await bob.get(base()).expect(200);
      await invite('pending@example.com', 'editor').expect(201);
      const link = await createLink('viewer');

      const sharing = (await alice.get(`${base()}/sharing`).expect(200)).body;
      expect(sharing).toEqual({
        owner: {
          userId: alice.id,
          name: 'Alice',
          email: alice.email,
          avatarUrl: null,
        },
        collaborators: [
          expect.objectContaining({ userId: bob.id, role: 'viewer' }),
        ],
        invitations: [
          expect.objectContaining({
            email: 'pending@example.com',
            role: 'editor',
          }),
        ],
        links: [
          expect.objectContaining({
            id: link.id,
            role: 'viewer',
            expiresAt: null,
            expired: false,
            members: [],
          }),
        ],
      });
    });

    it('does not exist for strangers or anonymous visitors', async () => {
      await invite(bob.email, 'editor').expect(201);
      await bob.get(base()).expect(200);
      const link = await createLink('editor');
      const invitation = (await invite('pending@example.com', 'viewer')).body
        .invitation;

      const attempts = [
        ['get', '/sharing'],
        ['post', '/collaborators', { email: mallory.email, role: 'editor' }],
        ['patch', `/collaborators/${bob.id}`, { role: 'viewer' }],
        ['delete', `/collaborators/${bob.id}`],
        ['delete', '/collaborators/me'],
        ['patch', `/invitations/${invitation.id}`, { role: 'editor' }],
        ['delete', `/invitations/${invitation.id}`],
        ['get', '/share-links'],
        ['post', '/share-links', { role: 'editor' }],
        ['delete', `/share-links/${link.id}`],
      ] as const;

      for (const [method, suffix, body] of attempts) {
        const path = `${base()}${suffix}`;
        const stranger =
          method === 'delete' || method === 'get'
            ? await mallory[method](path)
            : await mallory[method](path, body);
        expect([method, suffix, stranger.status]).toEqual([
          method,
          suffix,
          404,
        ]);
        expect(stranger.body.code).toBe('diagram_not_found');

        const nobody = await anonymous()[method](path).send(body);
        expect([method, suffix, nobody.status]).toEqual([method, suffix, 401]);
      }

      // Nothing changed.
      expect(await repo(Collaborator).countBy({ diagramId })).toBe(1);
      expect(await repo(DiagramInvitation).countBy({ diagramId })).toBe(1);
      expect(
        (await repo(ShareLink).findOneByOrFail({ id: link.id })).revokedAt,
      ).toBeNull();
    });

    it('never mixes up diagrams: ids must belong together', async () => {
      const other = (await alice.post('/api/v1/diagrams', { title: 'Other' }))
        .body.id;
      const link = await createLink('viewer');
      const invitation = (await invite('pending@example.com', 'viewer')).body
        .invitation;

      await alice
        .delete(`/api/v1/diagrams/${other}/share-links/${link.id}`)
        .expect(404);
      await alice
        .delete(`/api/v1/diagrams/${other}/invitations/${invitation.id}`)
        .expect(404);
      await alice
        .patch(`/api/v1/diagrams/${other}/invitations/${invitation.id}`, {
          role: 'editor',
        })
        .expect(404);
      expect(await repo(DiagramInvitation).count()).toBe(1);
      expect(
        (await repo(ShareLink).findOneByOrFail({ id: link.id })).revokedAt,
      ).toBeNull();
    });
  });

  // --- Share links ----------------------------------------------------------------
  describe('a share link', () => {
    it('is a long random address under the app', async () => {
      const first = await createLink('viewer');
      const second = await createLink('viewer');
      expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(first.url).toBe(`${TEST_APP_URL}/s/${first.token}`);
      expect(second.token).not.toBe(first.token);
    });

    it('shows the diagram to anyone who has it, without an account', async () => {
      const link = await createLink('viewer');
      const response = await anonymous()
        .get(`/api/v1/shared/${link.token}`)
        .expect(200);
      expect(response.body).toEqual({
        id: diagramId,
        title: 'Launch plan',
        code: CODE,
        kind: 'flowchart',
        theme: 'default',
        layout: 'elk',
        version: 1,
        updatedAt: expect.any(String),
        role: 'viewer',
        expiresAt: null,
        access: null,
      });
      // Private documents: not cached, not indexed.
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.headers['x-robots-tag']).toBe('noindex, nofollow');
      // Nothing about the owner leaks to a stranger holding the link.
      expect(JSON.stringify(response.body)).not.toContain(alice.email);
      expect(JSON.stringify(response.body)).not.toContain('Alice');
    });

    it('always shows the current content', async () => {
      const link = await createLink('viewer');
      await alice
        .patch(base(), {
          code: 'pie\n  "a": 1\n',
          title: 'Now a pie',
          version: 1,
        })
        .expect(200);
      const shared = (
        await anonymous().get(`/api/v1/shared/${link.token}`).expect(200)
      ).body;
      expect(shared).toMatchObject({
        title: 'Now a pie',
        code: 'pie\n  "a": 1\n',
        kind: 'pie',
        version: 2,
      });
    });

    it('gives an anonymous visitor nothing beyond reading, even an edit link', async () => {
      const link = await createLink('editor');
      const shared = (
        await anonymous().get(`/api/v1/shared/${link.token}`).expect(200)
      ).body;
      expect(shared.role).toBe('editor');

      await anonymous().get(base()).expect(401);
      await anonymous().patch(base()).send({ title: 'x' }).expect(401);
      await anonymous().post(`/api/v1/shared/${link.token}/join`).expect(401);
      // The token is not accepted as a credential anywhere else.
      await anonymous()
        .patch(base())
        .set('Authorization', `Bearer ${link.token}`)
        .send({ title: 'x' })
        .expect(401);
      await anonymous()
        .patch(`${base()}?token=${link.token}`)
        .send({ title: 'x' })
        .expect(401);
    });

    it.each([
      'does-not-exist',
      'a'.repeat(43),
      '../../etc/passwd',
      `${'a'.repeat(42)}!`,
      'a'.repeat(200),
    ])('answers 404 for the unknown token %j', async (token) => {
      const response = await anonymous()
        .get(`/api/v1/shared/${encodeURIComponent(token)}`)
        .expect(404);
      expect(response.body.code).toBe('share_link_not_found');
    });

    it('can only be created by the owner, with a sane expiry', async () => {
      const soon = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const link = (
        await alice
          .post(`${base()}/share-links`, { role: 'editor', expiresAt: soon })
          .expect(201)
      ).body;
      expect(link).toMatchObject({
        role: 'editor',
        expiresAt: soon,
        expired: false,
      });

      for (const expiresAt of [
        new Date(Date.now() - 1000).toISOString(),
        new Date(Date.now() + 4000 * DAY_MS).toISOString(),
        'tomorrow',
        '2030-13-45',
        12345,
      ]) {
        await alice
          .post(`${base()}/share-links`, { role: 'viewer', expiresAt })
          .expect(400);
      }
      await alice.post(`${base()}/share-links`, { role: 'owner' }).expect(400);
      await alice.post(`${base()}/share-links`, {}).expect(400);
      expect(await repo(ShareLink).count()).toBe(1);
    });

    it('stops working the moment it is revoked', async () => {
      const link = await createLink('viewer');
      await anonymous().get(`/api/v1/shared/${link.token}`).expect(200);

      await alice.delete(`${base()}/share-links/${link.id}`).expect(204);

      const gone = await anonymous()
        .get(`/api/v1/shared/${link.token}`)
        .expect(410);
      expect(gone.body.code).toBe('share_link_unavailable');
      expect(JSON.stringify(gone.body)).not.toContain('Launch plan');
      expect((await alice.get(`${base()}/share-links`)).body).toEqual([]);
      // Already revoked: there is nothing left to revoke.
      await alice.delete(`${base()}/share-links/${link.id}`).expect(404);
    });

    it('stops working when it expires', async () => {
      const link = await createLink(
        'viewer',
        new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      );
      await anonymous().get(`/api/v1/shared/${link.token}`).expect(200);

      // An hour later…
      await repo(ShareLink).update(
        { id: link.id },
        { expiresAt: new Date(Date.now() - 1000) },
      );
      const gone = await anonymous()
        .get(`/api/v1/shared/${link.token}`)
        .expect(410);
      expect(gone.body.code).toBe('share_link_unavailable');
      // The owner still sees it, marked as expired, and can clear it away.
      expect((await alice.get(`${base()}/share-links`)).body).toEqual([
        expect.objectContaining({ id: link.id, expired: true }),
      ]);
      await alice.delete(`${base()}/share-links/${link.id}`).expect(204);
    });

    it('leads nowhere while the diagram is in the trash', async () => {
      const link = await createLink('viewer');
      await alice.delete(base()).expect(204);
      await anonymous().get(`/api/v1/shared/${link.token}`).expect(410);

      await alice.post(`${base()}/restore`).expect(200);
      await anonymous().get(`/api/v1/shared/${link.token}`).expect(200);
    });
  });

  describe('opening a link while signed in', () => {
    let carol: TestUser;
    beforeEach(async () => {
      carol = await h.user('Carol');
    });

    it('tells the visitor what access they already have', async () => {
      const link = await createLink('viewer');
      const path = `/api/v1/shared/${link.token}`;
      expect((await carol.get(path).expect(200)).body.access).toBeNull();
      expect((await alice.get(path).expect(200)).body.access).toBe('owner');
      await invite(bob.email, 'editor').expect(201);
      expect((await bob.get(path).expect(200)).body.access).toBe('editor');
    });

    it('does not put the diagram in their account until they ask', async () => {
      const link = await createLink('editor');
      await carol.get(`/api/v1/shared/${link.token}`).expect(200);
      await carol.get(base()).expect(404);
      expect((await carol.get('/api/v1/diagrams?shared=true')).body.total).toBe(
        0,
      );
      expect(await repo(ShareLinkMember).count()).toBe(0);
    });

    it('lets them add a view link to "shared with me"', async () => {
      const link = await createLink('viewer');
      const joined = await carol
        .post(`/api/v1/shared/${link.token}/join`)
        .expect(200);
      expect(joined.body).toEqual({ diagramId, role: 'viewer' });

      expect((await carol.get(base()).expect(200)).body.role).toBe('viewer');
      await carol.patch(base(), { title: 'No' }).expect(403);
      const shared = (await carol.get('/api/v1/diagrams?shared=true')).body;
      expect(shared.items).toEqual([
        expect.objectContaining({ id: diagramId, role: 'viewer' }),
      ]);
      // Joining twice is harmless.
      await carol.post(`/api/v1/shared/${link.token}/join`).expect(200);
      expect(await repo(ShareLinkMember).count()).toBe(1);
    });

    it('lets them edit through an edit link, under their own name', async () => {
      const link = await createLink('editor');
      const joined = await carol
        .post(`/api/v1/shared/${link.token}/join`)
        .expect(200);
      expect(joined.body.role).toBe('editor');

      await carol
        .patch(base(), { code: 'flowchart LR\n  C --> D\n', version: 1 })
        .expect(200);
      const history = (await alice.get(`${base()}/versions`)).body;
      expect(history.items[0].authorName).toBe('Carol');

      // The owner sees who came in through the link.
      const sharing = (await alice.get(`${base()}/sharing`)).body;
      expect(sharing.links[0].members).toEqual([
        {
          userId: carol.id,
          name: 'Carol',
          avatarUrl: null,
          joinedAt: expect.any(String),
        },
      ]);
      expect(sharing.collaborators).toEqual([]);
      // Their email address is not handed to the owner.
      expect(JSON.stringify(sharing)).not.toContain(carol.email);
    });

    it('ends that access when the link is revoked', async () => {
      const link = await createLink('editor');
      await carol.post(`/api/v1/shared/${link.token}/join`).expect(200);
      await carol.get(base()).expect(200);

      await alice.delete(`${base()}/share-links/${link.id}`).expect(204);

      await carol.get(base()).expect(404);
      await carol.patch(base(), { title: 'x' }).expect(404);
      expect((await carol.get('/api/v1/diagrams?shared=true')).body.total).toBe(
        0,
      );
      await carol.post(`/api/v1/shared/${link.token}/join`).expect(410);
    });

    it('ends that access when the link expires', async () => {
      const link = await createLink(
        'editor',
        new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      );
      await carol.post(`/api/v1/shared/${link.token}/join`).expect(200);
      await carol.patch(base(), { title: 'While it lasts' }).expect(200);

      await repo(ShareLink).update(
        { id: link.id },
        { expiresAt: new Date(Date.now() - 1000) },
      );
      await carol.get(base()).expect(404);
      await carol.patch(base(), { title: 'Too late' }).expect(404);
      expect((await carol.get('/api/v1/diagrams?shared=true')).body.total).toBe(
        0,
      );
    });

    it('combines with an invitation: the stronger role applies', async () => {
      await invite(carol.email, 'viewer').expect(201);
      const link = await createLink('editor');
      await carol.post(`/api/v1/shared/${link.token}/join`).expect(200);

      expect((await carol.get(base())).body.role).toBe('editor');
      const shared = (await carol.get('/api/v1/diagrams?shared=true')).body;
      // Listed once, not once per grant.
      expect(shared.total).toBe(1);
      expect(shared.items[0].role).toBe('editor');

      // Without the link she is back to what she was invited as.
      await alice.delete(`${base()}/share-links/${link.id}`).expect(204);
      expect((await carol.get(base()).expect(200)).body.role).toBe('viewer');
    });

    it('lets the owner remove someone who came in through a link', async () => {
      const link = await createLink('editor');
      await carol.post(`/api/v1/shared/${link.token}/join`).expect(200);
      await alice.delete(`${base()}/collaborators/${carol.id}`).expect(204);
      await carol.get(base()).expect(404);
      expect(await repo(ShareLinkMember).count()).toBe(0);
    });

    it('lets them leave again', async () => {
      const link = await createLink('viewer');
      await carol.post(`/api/v1/shared/${link.token}/join`).expect(200);
      await carol.delete(`${base()}/collaborators/me`).expect(204);
      await carol.get(base()).expect(404);
      // The link itself still works for looking.
      await carol.get(`/api/v1/shared/${link.token}`).expect(200);
    });

    it('does nothing when the owner "joins" their own link', async () => {
      const link = await createLink('viewer');
      const joined = await alice
        .post(`/api/v1/shared/${link.token}/join`)
        .expect(200);
      expect(joined.body).toEqual({ diagramId, role: 'owner' });
      expect(await repo(ShareLinkMember).count()).toBe(0);
    });

    it('requires a CSRF token to join, like every other change', async () => {
      const link = await createLink('editor');
      const response = await as(
        h.testApp,
        carol.jar,
        'post',
        `/api/v1/shared/${link.token}/join`,
        { csrf: false },
      );
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('csrf_failed');
      expect(await repo(ShareLinkMember).count()).toBe(0);
    });
  });

  describe('housekeeping', () => {
    it('deletes links that have been dead for a month, and only those', async () => {
      const live = await createLink('viewer');
      const future = await createLink(
        'viewer',
        new Date(Date.now() + DAY_MS).toISOString(),
      );
      const justRevoked = await createLink('viewer');
      const longRevoked = await createLink('viewer');
      const longExpired = await createLink('editor');
      await repo(ShareLink).update(
        { id: justRevoked.id },
        { revokedAt: new Date(Date.now() - DAY_MS) },
      );
      await repo(ShareLink).update(
        { id: longRevoked.id },
        { revokedAt: new Date(Date.now() - 31 * DAY_MS) },
      );
      await repo(ShareLink).update(
        { id: longExpired.id },
        { expiresAt: new Date(Date.now() - 31 * DAY_MS) },
      );

      const purged = await h.testApp.app.get(SharingService).purgeDeadLinks();
      expect(purged).toBe(2);
      const left = (await repo(ShareLink).find()).map((link) => link.id).sort();
      expect(left).toEqual([live.id, future.id, justRevoked.id].sort());
    });
  });
});
