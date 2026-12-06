import { MAX_COMMENT_LENGTH } from '@freagram/shared';
import request from 'supertest';
import { createApiKey } from './support/api-key';
import { LiveClient, liveUrl, waitFor } from './support/collab';
import { type Harness, type TestUser, createHarness } from './support/harness';
import { type McpTestClient, connectAgent, listen } from './support/mcp';

const CODE = 'flowchart TD\n  Draft --> Review --> Publish\n';

/**
 * Comments on a diagram, and the role that may write them. Alice owns the
 * diagram; Vera may view it, Cole may comment, Eddie may edit. Mallory is a
 * signed-in stranger.
 */
describe('Comments (e2e)', () => {
  let h: Harness;
  let alice: TestUser;
  let vera: TestUser;
  let cole: TestUser;
  let eddie: TestUser;
  let mallory: TestUser;
  let diagramId: string;

  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(() => h.close());

  beforeEach(async () => {
    await h.testApp.resetDatabase();
    alice = await h.user('Alice');
    vera = await h.user('Vera');
    cole = await h.user('Cole');
    eddie = await h.user('Eddie');
    mallory = await h.user('Mallory');
    diagramId = (
      await alice.post('/api/v1/diagrams', { title: 'Launch plan', code: CODE })
    ).body.id;
    for (const [user, role] of [
      [vera, 'viewer'],
      [cole, 'commenter'],
      [eddie, 'editor'],
    ] as const) {
      await alice
        .post(`${base()}/collaborators`, { email: user.email, role })
        .expect(201);
    }
  });

  const base = () => `/api/v1/diagrams/${diagramId}`;
  const comments = () => `${base()}/comments`;
  const anchor = { type: 'node', id: 'Review', label: 'Review' };

  async function startThread(
    user: TestUser,
    body = 'Who reviews this?',
  ): Promise<string> {
    const response = await user.post(comments(), { body, anchor }).expect(201);
    return response.body.id as string;
  }

  async function mailsTo(
    email: string,
  ): Promise<Array<{ subject: string; text: string }>> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    return (await (
      await fetch(
        `${h.oauth.url}/resend/emails?to=${encodeURIComponent(email)}`,
      )
    ).json()) as Array<{ subject: string; text: string }>;
  }

  describe('the commenter role', () => {
    it('opens the diagram read-only, and is listed as such', async () => {
      const diagram = await cole.get(base()).expect(200);
      expect(diagram.body.role).toBe('commenter');
      await cole
        .patch(base(), { code: `${CODE}  Publish --> Done\n` })
        .expect(403);

      const shared = await cole.get('/api/v1/diagrams?shared=true').expect(200);
      expect(shared.body.items[0]).toMatchObject({
        id: diagramId,
        role: 'commenter',
      });
    });

    it('can be given by a link, and only to signed-in people', async () => {
      const link = await alice
        .post(`${base()}/share-links`, { role: 'commenter' })
        .expect(201);
      expect(link.body.role).toBe('commenter');
      const joined = await mallory
        .post(`/api/v1/shared/${link.body.token}/join`)
        .expect(200);
      expect(joined.body.role).toBe('commenter');
      await startThread(mallory, 'Joined through the link');
    });

    it('is the stronger of two grants', async () => {
      const link = await alice
        .post(`${base()}/share-links`, { role: 'commenter' })
        .expect(201);
      await vera.post(`/api/v1/shared/${link.body.token}/join`).expect(200);
      expect((await vera.get(base()).expect(200)).body.role).toBe('commenter');
    });
  });

  describe('who may do what', () => {
    it('lets anyone who can open the diagram read, and only commenters and up write', async () => {
      const threadId = await startThread(cole);

      for (const user of [alice, vera, cole, eddie]) {
        const listed = await user.get(comments()).expect(200);
        expect(listed.body).toHaveLength(1);
      }
      await vera.post(comments(), { body: 'Me too' }).expect(403);
      await vera
        .post(`${comments()}/${threadId}/replies`, { body: 'Me too' })
        .expect(403);
      await vera
        .post(`${comments()}/${threadId}/resolve`, { resolved: true })
        .expect(403);

      await eddie
        .post(`${comments()}/${threadId}/replies`, { body: 'Bob' })
        .expect(201);
      await alice.post(comments(), { body: 'Looks good overall' }).expect(201);
    });

    it('tells a stranger nothing, not even that there are comments', async () => {
      const threadId = await startThread(cole);
      await mallory.get(comments()).expect(404);
      await mallory.get(`${comments()}/${threadId}`).expect(404);
      await mallory.post(comments(), { body: 'Hi' }).expect(404);
      await mallory
        .post(`${comments()}/${threadId}/replies`, { body: 'Hi' })
        .expect(404);
      await mallory.delete(`${comments()}/items/${threadId}`).expect(404);
      await request(h.testApp.app.getHttpServer()).get(comments()).expect(401);
    });

    it('keeps comments to their own diagram', async () => {
      const threadId = await startThread(cole);
      const other = (
        await eddie.post('/api/v1/diagrams', { title: 'Mine', code: CODE })
      ).body.id as string;
      // Eddie owns the other diagram, and still cannot reach the thread
      // through it.
      await eddie
        .post(`/api/v1/diagrams/${other}/comments/${threadId}/replies`, {
          body: 'Sneaky',
        })
        .expect(404);
      await eddie
        .delete(`/api/v1/diagrams/${other}/comments/items/${threadId}`)
        .expect(404);
    });

    it('lets only the author change a comment, and the author or owner remove it', async () => {
      const threadId = await startThread(cole);
      await eddie
        .patch(`${comments()}/items/${threadId}`, { body: 'Changed' })
        .expect(403);
      const edited = await cole
        .patch(`${comments()}/items/${threadId}`, { body: 'Who reviews it?' })
        .expect(200);
      expect(edited.body.comments[0]).toMatchObject({
        body: 'Who reviews it?',
      });
      expect(edited.body.comments[0].editedAt).not.toBeNull();

      await eddie.delete(`${comments()}/items/${threadId}`).expect(403);
      const reply = await eddie
        .post(`${comments()}/${threadId}/replies`, { body: 'Bob' })
        .expect(201);
      const replyId = reply.body.comments[1].id as string;
      await eddie.delete(`${comments()}/items/${replyId}`).expect(204);

      // The owner removes the thread, and its replies with it.
      await eddie.post(`${comments()}/${threadId}/replies`, { body: 'Again' });
      await alice.delete(`${comments()}/items/${threadId}`).expect(204);
      expect((await alice.get(comments()).expect(200)).body).toEqual([]);
    });

    it('takes the pen away with the role', async () => {
      const threadId = await startThread(cole);
      await alice
        .patch(`${base()}/collaborators/${cole.id}`, { role: 'viewer' })
        .expect(200);
      await cole
        .post(`${comments()}/${threadId}/replies`, { body: 'Still here?' })
        .expect(403);
      await cole
        .patch(`${comments()}/items/${threadId}`, { body: 'Changed' })
        .expect(403);
      await cole.delete(`${comments()}/items/${threadId}`).expect(403);
    });
  });

  describe('threads', () => {
    it('keep where they are, who wrote what, and replies in order', async () => {
      const threadId = await startThread(cole);
      await eddie.post(`${comments()}/${threadId}/replies`, {
        body: 'Bob does',
      });
      await alice
        .post(comments(), { body: 'On the whole diagram' })
        .expect(201);

      const listed = (await vera.get(comments()).expect(200)).body;
      expect(listed).toHaveLength(2);
      expect(listed[0]).toMatchObject({
        id: threadId,
        anchor,
        resolvedAt: null,
        comments: [
          {
            body: 'Who reviews this?',
            author: { userId: cole.id, name: 'Cole' },
          },
          { body: 'Bob does', author: { userId: eddie.id, name: 'Eddie' } },
        ],
      });
      expect(listed[1]).toMatchObject({ anchor: null });
      // Names and pictures only: never anybody's address.
      expect(JSON.stringify(listed)).not.toContain('@');
    });

    it('can be about an attribute of an ER entity', async () => {
      const attribute = {
        type: 'attribute',
        id: 'CUSTOMER:0',
        label: 'string email PK',
      };
      const started = await cole
        .post(comments(), { body: 'Unique?', anchor: attribute })
        .expect(201);
      expect(started.body.anchor).toEqual(attribute);
    });

    it('are resolved and reopened, and a reply reopens them', async () => {
      const threadId = await startThread(cole);
      const resolved = await eddie
        .post(`${comments()}/${threadId}/resolve`, { resolved: true })
        .expect(200);
      expect(resolved.body.resolvedAt).not.toBeNull();
      expect(resolved.body.resolvedBy).toMatchObject({ userId: eddie.id });

      const reopened = await cole
        .post(`${comments()}/${threadId}/replies`, { body: 'Not yet' })
        .expect(201);
      expect(reopened.body).toMatchObject({
        resolvedAt: null,
        resolvedBy: null,
      });
    });

    it('refuse what is empty, too long or odd', async () => {
      await cole.post(comments(), { body: '   ' }).expect(400);
      await cole
        .post(comments(), { body: 'x'.repeat(MAX_COMMENT_LENGTH + 1) })
        .expect(400);
      await cole
        .post(comments(), {
          body: 'Hi',
          anchor: { type: 'planet', id: 'A', label: '' },
        })
        .expect(400);
      await cole.post(comments(), { body: 'Hi', extra: true }).expect(400);
      await cole.post(comments(), { body: 'a\u0000b' }).expect(400);
      const trimmed = await cole
        .post(comments(), { body: '  Hi  ' })
        .expect(201);
      expect(trimmed.body.comments[0].body).toBe('Hi');
    });

    it('go with the diagram', async () => {
      await startThread(cole);
      await alice.delete(base()).expect(204);
      await cole.get(comments()).expect(404);
      await alice.get(comments()).expect(404);
    });
  });

  describe('mentions', () => {
    it('lists the people who can open the diagram, without addresses', async () => {
      const people = (await cole.get(`${comments()}/people`).expect(200)).body;
      expect(people.map((one: { name: string }) => one.name).sort()).toEqual([
        'Alice',
        'Eddie',
        'Vera',
      ]);
      expect(JSON.stringify(people)).not.toContain('@');
      await vera.get(`${comments()}/people`).expect(403);
    });

    it('emails who is mentioned, once in a while, without the words', async () => {
      await cole
        .post(comments(), {
          body: '@Eddie secret plans inside',
          mentions: [eddie.id, mallory.id],
        })
        .expect(201);
      await cole
        .post(comments(), { body: '@Eddie again', mentions: [eddie.id] })
        .expect(201);

      const mails = (await mailsTo(eddie.email)).filter(
        (mail) => mail.subject !== 'A diagram was shared with you on Freagram',
      );
      expect(mails).toHaveLength(1);
      expect(mails[0].subject).toBe(
        'You were mentioned in a comment on Freagram',
      );
      expect(mails[0].text).toContain('Cole mentioned you');
      expect(mails[0].text).toContain(`/d/${diagramId}?comment=`);
      expect(mails[0].text).not.toContain('secret plans');
      // Mallory cannot open the diagram: no email.
      expect(
        (await mailsTo(mallory.email)).filter((mail) =>
          mail.subject.includes('mentioned'),
        ),
      ).toHaveLength(0);
    });
  });

  describe('live', () => {
    it('tells whoever has the diagram open that the comments changed', async () => {
      const url = await liveUrl(h.testApp);
      const tab = await new LiveClient(url, vera.jar, diagramId).synced();
      try {
        expect(tab.commentsRevision).toBe(0);
        const threadId = await startThread(cole);
        await waitFor(() => tab.commentsRevision === 1, 'the first note');
        await eddie
          .post(`${comments()}/${threadId}/resolve`, { resolved: true })
          .expect(200);
        await waitFor(() => tab.commentsRevision === 2, 'the second note');
      } finally {
        tab.close();
      }
    });
  });

  describe('agents', () => {
    let agent: McpTestClient;

    afterEach(() => agent?.close());

    it('read, add, reply to and resolve comments with the person’s rights', async () => {
      const url = await listen(h.testApp);
      const key = await createApiKey(h.testApp, cole, undefined, 'Claude');
      agent = await connectAgent(url, key.key);

      const added = await agent.call<{ id: string; anchor: unknown }>(
        'add_comment',
        {
          id: diagramId,
          text: 'Split this step in two?',
          anchor_id: 'Review',
          anchor_label: 'Review',
        },
      );
      expect(added.isError).toBe(false);
      expect(added.data.anchor).toEqual(anchor);

      const replied = await agent.call<{ comments: unknown[] }>('add_comment', {
        id: diagramId,
        text: 'Done.',
        thread_id: added.data.id,
      });
      expect(replied.data.comments).toHaveLength(2);

      const resolved = await agent.call<{ resolvedAt: string | null }>(
        'resolve_comment',
        { id: diagramId, thread_id: added.data.id },
      );
      expect(resolved.data.resolvedAt).not.toBeNull();

      const open = await agent.call<{ threads: unknown[] }>('list_comments', {
        id: diagramId,
        resolved: false,
      });
      expect(open.data.threads).toEqual([]);

      // A viewer's agent reads and cannot write.
      const viewerKey = await createApiKey(
        h.testApp,
        vera,
        undefined,
        'Claude',
      );
      const viewer = await connectAgent(url, viewerKey.key);
      try {
        const listed = await viewer.call<{ threads: unknown[] }>(
          'list_comments',
          {
            id: diagramId,
          },
        );
        expect(listed.data.threads).toHaveLength(1);
        const refused = await viewer.call('add_comment', {
          id: diagramId,
          text: 'Me too',
        });
        expect(refused.isError).toBe(true);
      } finally {
        await viewer.close();
      }
    });
  });
});
