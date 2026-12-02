import { CSRF_COOKIE_NAME, PRIVACY_POLICY_VERSION } from '@freagram/shared';
import request from 'supertest';
import { OAuthAccount, RefreshToken, User } from '../src/database/entities';
import { RedisService } from '../src/redis/redis.service';
import { as, signIn } from './support/auth-helpers';
import { CookieJar } from './support/cookie-jar';
import {
  type MockIdentity,
  type MockOAuthServer,
  startMockOAuthServer,
} from './support/mock-oauth-server';
import { type TestApp, createTestApp } from './support/test-app';

const ada: MockIdentity = {
  sub: 'google-ada',
  email: 'Ada@Example.com',
  name: 'Ada Lovelace',
  picture: 'https://img.example/ada.png',
};

describe('Authentication (e2e)', () => {
  let oauth: MockOAuthServer;
  let testApp: TestApp;

  beforeAll(async () => {
    oauth = await startMockOAuthServer();
    testApp = await createTestApp(oauth.env);
  });

  afterAll(async () => {
    await testApp.close();
    await oauth.close();
  });

  beforeEach(async () => {
    await testApp.resetDatabase();
  });

  const users = () => testApp.dataSource.getRepository(User);
  const accounts = () => testApp.dataSource.getRepository(OAuthAccount);
  const refreshTokens = () => testApp.dataSource.getRepository(RefreshToken);

  describe('providers', () => {
    it('lists the configured providers', async () => {
      const response = await request(testApp.app.getHttpServer())
        .get('/api/auth/providers')
        .expect(200);
      expect(response.body).toEqual({ providers: ['github', 'google'] });
    });
  });

  describe('protected routes', () => {
    it('rejects anonymous requests with a structured 401', async () => {
      const response = await request(testApp.app.getHttpServer())
        .get('/api/v1/me')
        .expect(401);
      expect(response.body).toEqual({
        statusCode: 401,
        code: 'unauthenticated',
        message: 'Authentication required',
      });
    });

    it('rejects a forged access cookie', async () => {
      const jar = new CookieJar();
      jar.set('fg_access', 'not.a.jwt');
      await as(testApp, jar, 'get', '/api/v1/me').expect(401);
    });

    it('rejects an access token signed with a different key', async () => {
      // A syntactically valid HS256 JWT, signed with the wrong secret.
      const forged =
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
        Buffer.from(
          JSON.stringify({
            sub: '00000000-0000-0000-0000-000000000000',
            sid: 'x',
            iss: 'freagram',
            aud: 'freagram:web',
            exp: Math.floor(Date.now() / 1000) + 600,
          }),
        ).toString('base64url') +
        '.c2lnbmF0dXJl';
      const jar = new CookieJar();
      jar.set('fg_access', forged);
      await as(testApp, jar, 'get', '/api/v1/me').expect(401);
    });
  });

  describe('signing in', () => {
    it('creates a user on first Google sign-in and starts a session', async () => {
      const { jar, response, landedOn } = await signIn(testApp, 'google', ada);

      expect(response.status).toBe(302);
      expect(landedOn).toBe('/');
      expect(jar.names()).toEqual(['fg_access', 'fg_csrf', 'fg_refresh']);

      const me = await as(testApp, jar, 'get', '/api/v1/me').expect(200);
      expect(me.body.user).toMatchObject({
        email: 'ada@example.com',
        name: 'Ada Lovelace',
        avatarUrl: 'https://img.example/ada.png',
      });
      expect(me.body.accounts).toEqual([
        expect.objectContaining({
          provider: 'google',
          email: 'ada@example.com',
        }),
      ]);
      expect(me.body.auth).toEqual({ kind: 'session' });
      expect(await users().count()).toBe(1);
    });

    it('records that a new account agreed to the privacy policy', async () => {
      await signIn(testApp, 'google', ada);
      const user = await users().findOneByOrFail({});
      expect(user.privacyVersion).toBe(PRIVACY_POLICY_VERSION);
      expect(user.privacyAcceptedAt).toBeInstanceOf(Date);
    });

    it('makes no account for a first sign-in without the privacy box', async () => {
      const { landedOn, jar } = await signIn(testApp, 'google', ada, {
        withoutPrivacy: true,
      });
      expect(landedOn).toBe('/signup?error=privacy_required');
      expect(jar.value('fg_access')).toBeUndefined();
      expect(await users().count()).toBe(0);
      expect(await accounts().count()).toBe(0);
    });

    it('keeps where a first-timer was heading while asking', async () => {
      const { landedOn } = await signIn(testApp, 'google', ada, {
        withoutPrivacy: true,
        returnTo: '/d/abc',
      });
      expect(landedOn).toBe(
        '/signup?error=privacy_required&returnTo=%2Fd%2Fabc',
      );
    });

    it('signs a returning user in without asking again', async () => {
      const first = await signIn(testApp, 'google', ada);
      const again = await signIn(testApp, 'google', ada, {
        withoutPrivacy: true,
      });
      expect(again.landedOn).toBe('/');
      const a = await as(testApp, first.jar, 'get', '/api/v1/me').expect(200);
      const b = await as(testApp, again.jar, 'get', '/api/v1/me').expect(200);
      expect(b.body.user.id).toBe(a.body.user.id);
    });

    it('sets hardened cookie attributes', async () => {
      const { jar } = await signIn(testApp, 'google', ada);

      expect(jar.get('fg_access')).toMatchObject({
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
        path: '/',
        maxAge: 900,
      });
      expect(jar.get('fg_refresh')).toMatchObject({
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
        // Only ever sent to the auth endpoints.
        path: '/api/auth',
        maxAge: 30 * 24 * 60 * 60,
      });
      // Readable by the web app (it must echo it), but still Secure + Lax.
      expect(jar.get(CSRF_COOKIE_NAME)).toMatchObject({
        httpOnly: false,
        secure: true,
        sameSite: 'Lax',
        path: '/',
      });
      // The single-use OAuth state cookie is gone after the callback.
      expect(jar.get('fg_oauth_state')).toBeUndefined();
    });

    it('stores only a hash of the refresh token', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      const raw = jar.value('fg_refresh') as string;
      const rows = await refreshTokens().find();
      expect(rows).toHaveLength(1);
      expect(rows[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
      expect(rows[0].tokenHash).not.toContain(raw);
      expect(JSON.stringify(rows)).not.toContain(raw);
    });

    it('signs a returning user into the same account', async () => {
      const first = await signIn(testApp, 'google', ada);
      const second = await signIn(testApp, 'google', {
        ...ada,
        name: 'Changed At Provider',
      });
      const a = await as(testApp, first.jar, 'get', '/api/v1/me').expect(200);
      const b = await as(testApp, second.jar, 'get', '/api/v1/me').expect(200);
      expect(b.body.user.id).toBe(a.body.user.id);
      // The name the user has in Freagram is theirs to manage.
      expect(b.body.user.name).toBe('Ada Lovelace');
      expect(await users().count()).toBe(1);
      expect(await accounts().count()).toBe(1);
    });

    it('returns to a safe in-app path after sign-in', async () => {
      const { landedOn } = await signIn(testApp, 'google', ada, {
        returnTo: '/d/abc?panel=history',
      });
      expect(landedOn).toBe('/d/abc?panel=history');
    });

    it.each(['https://evil.example/', '//evil.example', '/\\evil.example'])(
      'refuses to redirect to %s after sign-in',
      async (returnTo) => {
        const { landedOn, response } = await signIn(testApp, 'google', ada, {
          returnTo,
        });
        expect(landedOn).toBe('/');
        expect(response.headers['location']).toBe('http://localhost:4200/');
      },
    );
  });

  describe('linking providers by verified email', () => {
    it('links GitHub to the existing user when the email is verified', async () => {
      const google = await signIn(testApp, 'google', ada);
      const github = await signIn(testApp, 'github', {
        sub: 'github-4242',
        email: 'ada@example.com',
        name: 'ada-gh',
      });

      const viaGoogle = await as(testApp, google.jar, 'get', '/api/v1/me');
      const viaGithub = await as(testApp, github.jar, 'get', '/api/v1/me');
      expect(viaGithub.body.user.id).toBe(viaGoogle.body.user.id);
      expect(
        viaGithub.body.accounts.map((a: { provider: string }) => a.provider),
      ).toEqual(['google', 'github']);
      expect(await users().count()).toBe(1);
    });

    it('refuses an unverified email and does not link or create anything', async () => {
      await signIn(testApp, 'google', ada);

      const attack = await signIn(testApp, 'github', {
        sub: 'github-attacker',
        email: 'ada@example.com',
        emailVerified: false,
        name: 'Mallory',
      });

      expect(attack.landedOn).toBe('/login?error=email_unverified');
      expect(attack.jar.get('fg_access')).toBeUndefined();
      expect(attack.jar.get('fg_refresh')).toBeUndefined();
      expect(await users().count()).toBe(1);
      expect(await accounts().count()).toBe(1);
      expect(await accounts().findOneBy({ provider: 'github' })).toBeNull();
    });

    it('refuses an unverified email even for a brand-new address', async () => {
      const result = await signIn(testApp, 'github', {
        sub: 'github-new',
        email: 'new@example.com',
        emailVerified: false,
      });
      expect(result.landedOn).toBe('/login?error=email_unverified');
      expect(await users().count()).toBe(0);
    });

    it('keeps accounts with different emails separate', async () => {
      await signIn(testApp, 'google', ada);
      await signIn(testApp, 'github', {
        sub: 'github-grace',
        email: 'grace@example.com',
      });
      expect(await users().count()).toBe(2);
    });
  });

  describe('OAuth flow protection', () => {
    it('rejects a callback whose state does not match the cookie', async () => {
      const result = await signIn(testApp, 'google', ada, {
        overrideState: 'attacker-chosen-state',
      });
      expect(result.landedOn).toBe('/login?error=state_mismatch');
      expect(result.jar.get('fg_access')).toBeUndefined();
      expect(await users().count()).toBe(0);
    });

    it('rejects a callback arriving in a browser that did not start the flow', async () => {
      const result = await signIn(testApp, 'google', ada, {
        dropStateCookie: true,
      });
      expect(result.landedOn).toBe('/login?error=state_mismatch');
      expect(await users().count()).toBe(0);
    });

    it('rejects a tampered state cookie', async () => {
      const jar = new CookieJar();
      const start = await request(testApp.app.getHttpServer()).get(
        '/api/auth/google',
      );
      jar.store(start);
      const state = new URL(start.headers['location']).searchParams.get(
        'state',
      ) as string;
      // Re-sign attempt: swap the payload but keep the old signature.
      const [, signature] = (jar.value('fg_oauth_state') as string).split('.');
      const forgedPayload = Buffer.from(
        JSON.stringify({
          h: state,
          s: { mode: 'link', userId: 'someone-else', returnTo: '/' },
          e: Date.now() + 60_000,
        }),
      ).toString('base64url');
      jar.set('fg_oauth_state', `${forgedPayload}.${signature}`, '/api/auth');

      const path = `/api/auth/google/callback?code=anything&state=${state}`;
      const response = await request(testApp.app.getHttpServer())
        .get(path)
        .set('Cookie', jar.header(path));
      expect(response.headers['location']).toBe(
        'http://localhost:4200/login?error=state_mismatch',
      );
    });

    it('reports a cancelled consent screen', async () => {
      const result = await signIn(testApp, 'google', ada, { deny: true });
      expect(result.landedOn).toBe('/login?error=access_denied');
      expect(await users().count()).toBe(0);
    });

    it('reports a provider that rejects the code', async () => {
      const jar = new CookieJar();
      const start = await request(testApp.app.getHttpServer()).get(
        '/api/auth/github',
      );
      jar.store(start);
      const state = new URL(start.headers['location']).searchParams.get(
        'state',
      ) as string;
      const path = `/api/auth/github/callback?code=not-a-real-code&state=${state}`;
      const response = await request(testApp.app.getHttpServer())
        .get(path)
        .set('Cookie', jar.header(path));
      expect(response.headers['location']).toBe(
        'http://localhost:4200/login?error=provider_error',
      );
    });
  });

  describe('CSRF protection', () => {
    it('blocks a state-changing request without the CSRF header', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      const response = await as(testApp, jar, 'patch', '/api/v1/me', {
        csrf: false,
      })
        .send({ name: 'Hacked' })
        .expect(403);
      expect(response.body.code).toBe('csrf_failed');
      expect((await users().findOneByOrFail({})).name).toBe('Ada Lovelace');
    });

    it('allows it with the header that matches the cookie', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      const response = await as(testApp, jar, 'patch', '/api/v1/me')
        .send({ name: '  Countess of Lovelace  ' })
        .expect(200);
      expect(response.body.name).toBe('Countess of Lovelace');
    });

    it("rejects another session's CSRF token, even if header and cookie agree", async () => {
      const victim = await signIn(testApp, 'google', ada);
      const attacker = await signIn(testApp, 'github', {
        sub: 'github-mallory',
        email: 'mallory@example.com',
      });
      const attackerToken = attacker.jar.value(CSRF_COOKIE_NAME) as string;

      // Cookie injection scenario: the attacker manages to plant their own
      // CSRF cookie in the victim's browser and sends the matching header.
      const jar = victim.jar.clone();
      jar.set(CSRF_COOKIE_NAME, attackerToken);
      const response = await as(testApp, jar, 'patch', '/api/v1/me', {
        csrf: attackerToken,
      })
        .send({ name: 'Hacked' })
        .expect(403);
      expect(response.body.code).toBe('csrf_failed');
    });

    it('does not require a CSRF token for reads', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      await as(testApp, jar, 'get', '/api/v1/me', { csrf: false }).expect(200);
    });
  });

  describe('password sign-up', () => {
    const body = {
      name: 'Grace Hopper',
      username: 'grace',
      email: 'grace@example.com',
      password: 'a long enough password',
    };
    const signUp = (fields: object) =>
      request(testApp.app.getHttpServer())
        .post('/api/auth/password/signup')
        .send(fields);
    const signInWith = (identifier: string, password: string) =>
      request(testApp.app.getHttpServer())
        .post('/api/auth/password/signin')
        .send({ identifier, password });

    /** What the mock Resend got for an address, once it stops arriving. */
    async function mailsTo(to: string, atLeast = 1) {
      for (let tries = 0; ; tries++) {
        const response = await fetch(
          `${oauth.url}/resend/emails?to=${encodeURIComponent(to)}`,
        );
        const mails = (await response.json()) as Array<{
          subject: string;
          text: string;
        }>;
        if (mails.length >= atLeast || tries > 20) {
          // A little longer, so that a mail that should not come has time to.
          await new Promise((resolve) => setTimeout(resolve, 100));
          return (await (
            await fetch(
              `${oauth.url}/resend/emails?to=${encodeURIComponent(to)}`,
            )
          ).json()) as typeof mails;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    }

    beforeEach(async () => {
      const redis = await testApp.app.get(RedisService).client();
      const keys = await redis.keys('signup:*');
      if (keys.length > 0) await redis.del(...keys);
    });

    it('answers the same for an address that has an account, and tells its owner', async () => {
      await signIn(testApp, 'google', {
        sub: 'google-taken',
        email: 'taken@example.com',
        name: 'Taken',
      });
      const response = await signUp({
        ...body,
        email: 'taken@example.com',
        username: 'not-taken',
        acceptPrivacy: true,
      }).expect(201);
      expect(response.body).toEqual({ status: 'pending' });

      const [mail, ...more] = await mailsTo('taken@example.com');
      expect(more).toEqual([]);
      expect(mail.subject).toBe('You already have a Freagram account');
      const redis = await testApp.app.get(RedisService).client();
      expect(await redis.keys('signup:token:*')).toEqual([]);
    });

    it('mails an address once a minute at most, says so, and keeps the first link working', async () => {
      const email = 'flood@example.com';
      await signUp({
        ...body,
        email,
        username: 'flood0',
        acceptPrivacy: true,
      }).expect(201);
      for (let i = 1; i < 4; i++) {
        const refused = await signUp({
          ...body,
          email,
          username: `flood${i}`,
          acceptPrivacy: true,
        }).expect(429);
        expect(refused.body).toMatchObject({ code: 'signup_mail_wait' });
        expect(refused.body.retryAfterSeconds).toBeGreaterThan(0);
        expect(refused.body.retryAfterSeconds).toBeLessThanOrEqual(60);
      }
      const mails = await mailsTo(email);
      expect(mails).toHaveLength(1);

      const token = /confirm-signup\?token=([\w-]+)/.exec(mails[0].text)?.[1];
      expect(token).toBeDefined();
      await request(testApp.app.getHttpServer())
        .post('/api/auth/signup/confirm')
        .send({ token, password: body.password })
        .expect(200);
      expect(await users().findOneByOrFail({ email })).toMatchObject({
        username: 'flood0',
      });
    });

    it('says how long to wait once an address had its emails for the hour', async () => {
      const email = 'hourly@example.com';
      const redis = await testApp.app.get(RedisService).client();
      for (let i = 0; i < 5; i++) {
        // As if a minute had passed since the last one.
        await redis.del(`signup:mailed:${email}`);
        await signUp({
          ...body,
          email,
          username: `hourly${i}`,
          acceptPrivacy: true,
        }).expect(201);
      }
      await redis.del(`signup:mailed:${email}`);
      const refused = await signUp({
        ...body,
        email,
        username: 'hourly5',
        acceptPrivacy: true,
      }).expect(429);
      expect(refused.body).toMatchObject({ code: 'signup_mail_wait' });
      expect(refused.body.retryAfterSeconds).toBeGreaterThan(60);
      expect(await mailsTo(email, 5)).toHaveLength(5);
    });

    it('makes the account only for whoever knows the password chosen', async () => {
      // Someone signs up with another person's address and their own
      // password; that person clicks the link they were mailed.
      const email = 'victim@example.com';
      await signUp({
        ...body,
        email,
        username: 'victim',
        acceptPrivacy: true,
      }).expect(201);
      const [mail] = await mailsTo(email);
      const token = /confirm-signup\?token=([\w-]+)/.exec(mail.text)?.[1];
      const confirm = (password: string) =>
        request(testApp.app.getHttpServer())
          .post('/api/auth/signup/confirm')
          .send({ token, password });

      const refused = await confirm('the victim does not know this').expect(
        401,
      );
      expect(refused.body.code).toBe('wrong_password');
      expect(await users().countBy({ email })).toBe(0);
      await confirm('').expect(400);

      // The link still works for the one who signed up.
      await confirm(body.password).expect(200);
      expect(await users().countBy({ email })).toBe(1);
      const again = await confirm(body.password).expect(400);
      expect(again.body.code).toBe('link_invalid');
    });

    it('answers about a held username the same, whoever has the address', async () => {
      await signUp({
        ...body,
        email: 'first@example.com',
        username: 'held',
        acceptPrivacy: true,
      }).expect(201);
      await signIn(testApp, 'google', {
        sub: 'google-registered',
        email: 'registered@example.com',
        name: 'Registered',
      });
      for (const email of ['registered@example.com', 'nobody@example.com']) {
        const response = await signUp({
          ...body,
          email,
          username: 'held',
          acceptPrivacy: true,
        }).expect(409);
        expect(response.body.code).toBe('username_taken');
      }
    });

    it('says a sign-up waits only to whoever knows its password', async () => {
      await signUp({
        ...body,
        email: 'waiting@example.com',
        username: 'waiting',
        acceptPrivacy: true,
      }).expect(201);

      for (const identifier of ['waiting@example.com', 'waiting']) {
        const right = await signInWith(identifier, body.password).expect(403);
        expect(right.body.code).toBe('confirm_email_first');
        const wrong = await signInWith(identifier, 'not the password').expect(
          401,
        );
        expect(wrong.body.code).not.toBe('confirm_email_first');
      }
    });

    it('refuses an account without agreeing to the privacy policy', async () => {
      for (const acceptPrivacy of [undefined, false, 'true']) {
        const response = await signUp({ ...body, acceptPrivacy }).expect(400);
        expect(response.body.code).toBe('validation_failed');
      }
      expect(await users().count()).toBe(0);
    });

    it('keeps the agreement with the sign-up until it is confirmed', async () => {
      const response = await signUp({ ...body, acceptPrivacy: true }).expect(
        201,
      );
      // Email can be sent here: the sign-up waits for its address.
      expect(response.body.status).toBe('pending');
      const redis = await testApp.app.get(RedisService).client();
      const [key] = await redis.keys('signup:token:*');
      const pending = JSON.parse((await redis.get(key)) as string);
      expect(Date.parse(pending.privacyAcceptedAt)).toBeGreaterThan(
        Date.now() - 60_000,
      );
      await redis.del(key);
    });
  });

  describe('profile validation', () => {
    it('rejects an empty name and unknown fields without echoing input', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      const empty = await as(testApp, jar, 'patch', '/api/v1/me')
        .send({ name: '   ' })
        .expect(400);
      expect(empty.body.code).toBe('validation_failed');
      expect(Array.isArray(empty.body.details)).toBe(true);

      const extra = await as(testApp, jar, 'patch', '/api/v1/me')
        .send({ name: 'Ada', email: 'sneaky-secret-value@example.com' })
        .expect(400);
      expect(JSON.stringify(extra.body)).not.toContain('sneaky-secret-value');
    });
  });

  describe('refresh token rotation', () => {
    it('issues new tokens and keeps the session working', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      const before = {
        access: jar.value('fg_access'),
        refresh: jar.value('fg_refresh'),
        csrf: jar.value(CSRF_COOKIE_NAME),
      };

      const response = await as(testApp, jar, 'post', '/api/auth/refresh');
      expect(response.status).toBe(200);
      jar.store(response);

      expect(jar.value('fg_refresh')).not.toBe(before.refresh);
      expect(jar.value('fg_access')).toBeDefined();
      // The CSRF token is per session: a refresh in one tab must not
      // invalidate the token other tabs are already using.
      expect(jar.value(CSRF_COOKIE_NAME)).toBe(before.csrf);
      await as(testApp, jar, 'get', '/api/v1/me').expect(200);
      // Mutations still work: the CSRF token follows the session.
      await as(testApp, jar, 'patch', '/api/v1/me')
        .send({ name: 'Still Ada' })
        .expect(200);
    });

    it('requires the CSRF token', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      const response = await as(testApp, jar, 'post', '/api/auth/refresh', {
        csrf: false,
      }).expect(403);
      expect(response.body.code).toBe('csrf_failed');
    });

    it('fails without a refresh cookie', async () => {
      const response = await request(testApp.app.getHttpServer())
        .post('/api/auth/refresh')
        .expect(401);
      expect(response.body.code).toBe('session_expired');
    });

    it('tolerates the same token twice within the grace window (two tabs)', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      const tabA = jar.clone();
      const tabB = jar.clone();
      const [a, b] = await Promise.all([
        as(testApp, tabA, 'post', '/api/auth/refresh'),
        as(testApp, tabB, 'post', '/api/auth/refresh'),
      ]);
      expect([a.status, b.status]).toEqual([200, 200]);
      tabA.store(a);
      tabB.store(b);
      await as(testApp, tabA, 'get', '/api/v1/me').expect(200);
      await as(testApp, tabB, 'get', '/api/v1/me').expect(200);
    });

    it('treats reuse of a rotated token as theft and revokes the whole session', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      const stolen = jar.clone(); // attacker copies the cookies now

      const legit = await as(testApp, jar, 'post', '/api/auth/refresh');
      expect(legit.status).toBe(200);
      jar.store(legit);

      // Move the rotation outside the grace window.
      await refreshTokens()
        .createQueryBuilder()
        .update()
        .set({ rotatedAt: new Date(Date.now() - 60_000) })
        .where('rotated_at IS NOT NULL')
        .execute();

      const replay = await as(testApp, stolen, 'post', '/api/auth/refresh');
      expect(replay.status).toBe(401);
      expect(replay.body.code).toBe('session_revoked');

      // The legitimate browser is signed out too: the session is burned.
      const after = await as(testApp, jar, 'post', '/api/auth/refresh');
      expect(after.status).toBe(401);
      const rows = await refreshTokens().find();
      expect(rows.length).toBeGreaterThanOrEqual(2);
      expect(rows.every((row) => row.revokedAt !== null)).toBe(true);
    });

    it('rejects an expired refresh token', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      await refreshTokens()
        .createQueryBuilder()
        .update()
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .execute();
      const response = await as(testApp, jar, 'post', '/api/auth/refresh');
      expect(response.status).toBe(401);
      expect(response.body.code).toBe('session_expired');
    });
  });

  describe('signing out', () => {
    it('clears the cookies and revokes the refresh token', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      const before = jar.clone();

      const response = await as(testApp, jar, 'post', '/api/auth/logout');
      expect(response.status).toBe(204);
      jar.store(response);
      expect(jar.names()).toEqual([]);

      // A copy of the old cookies cannot be used to get new tokens.
      const replay = await as(testApp, before, 'post', '/api/auth/refresh');
      expect(replay.status).toBe(401);
    });

    it('does not let another site sign the user out (no CSRF token)', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      await as(testApp, jar, 'post', '/api/auth/logout', { csrf: false });
      const rows = await refreshTokens().find();
      expect(rows.every((row) => row.revokedAt === null)).toBe(true);
    });
  });

  describe('connecting and disconnecting providers', () => {
    const adaGithub: MockIdentity = {
      sub: 'github-ada',
      email: 'ada-work@example.com',
      name: 'ada',
    };

    it('connects a second provider to the signed-in user', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      const link = await signIn(testApp, 'github', adaGithub, {
        jar,
        link: true,
      });
      expect(link.landedOn).toBe('/settings/accounts?connected=github');

      const me = await as(testApp, jar, 'get', '/api/v1/me').expect(200);
      expect(me.body.accounts).toEqual([
        expect.objectContaining({ provider: 'google' }),
        expect.objectContaining({
          provider: 'github',
          email: 'ada-work@example.com',
        }),
      ]);
      expect(await users().count()).toBe(1);

      // ...and can then sign in with it.
      const viaGithub = await signIn(testApp, 'github', adaGithub);
      const again = await as(testApp, viaGithub.jar, 'get', '/api/v1/me');
      expect(again.body.user.id).toBe(me.body.user.id);
    });

    it('sends a signed-out visitor to the sign-in page instead of the provider', async () => {
      const response = await request(testApp.app.getHttpServer()).get(
        '/api/auth/github/link',
      );
      expect(response.status).toBe(302);
      expect(response.headers['location']).toBe(
        'http://localhost:4200/login?returnTo=%2Fsettings%2Faccounts',
      );
    });

    it('refuses to connect a provider account that belongs to someone else', async () => {
      const grace = { sub: 'github-grace', email: 'grace@example.com' };
      await signIn(testApp, 'github', grace);
      const { jar } = await signIn(testApp, 'google', ada);

      const link = await signIn(testApp, 'github', grace, { jar, link: true });
      expect(link.landedOn).toBe('/settings/accounts?error=account_in_use');
      const me = await as(testApp, jar, 'get', '/api/v1/me').expect(200);
      expect(me.body.accounts).toHaveLength(1);
    });

    it('refuses to connect an unverified provider account', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      const link = await signIn(
        testApp,
        'github',
        { ...adaGithub, emailVerified: false },
        { jar, link: true },
      );
      expect(link.landedOn).toBe('/settings/accounts?error=email_unverified');
    });

    it('will not disconnect the only sign-in method', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      const response = await as(
        testApp,
        jar,
        'delete',
        '/api/v1/me/accounts/google',
      ).expect(409);
      expect(response.body.code).toBe('last_sign_in_method');
      expect(await accounts().count()).toBe(1);
    });

    it('disconnects one of two providers', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      await signIn(testApp, 'github', adaGithub, { jar, link: true });

      await as(testApp, jar, 'delete', '/api/v1/me/accounts/github').expect(
        204,
      );
      const me = await as(testApp, jar, 'get', '/api/v1/me').expect(200);
      expect(me.body.accounts).toEqual([
        expect.objectContaining({ provider: 'google' }),
      ]);

      await as(testApp, jar, 'delete', '/api/v1/me/accounts/github').expect(
        404,
      );
      await as(testApp, jar, 'delete', '/api/v1/me/accounts/facebook').expect(
        400,
      );
    });
  });

  describe('deleting the account', () => {
    it('removes the user and everything that belongs to them', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      const other = await signIn(testApp, 'github', {
        sub: 'github-grace',
        email: 'grace@example.com',
      });

      const response = await as(testApp, jar, 'delete', '/api/v1/me');
      expect(response.status).toBe(204);

      expect(await users().findOneBy({ email: 'ada@example.com' })).toBeNull();
      expect(await accounts().countBy({ provider: 'google' })).toBe(0);
      // Someone else's data is untouched.
      expect(await users().count()).toBe(1);
      await as(testApp, other.jar, 'get', '/api/v1/me').expect(200);

      // The still-unexpired access token no longer resolves to anyone.
      const stale = await as(testApp, jar, 'get', '/api/v1/me');
      expect(stale.status).toBe(404);
      expect(stale.body.code).toBe('user_not_found');
      // ...and the refresh token died with the account.
      await as(testApp, jar, 'post', '/api/auth/refresh').expect(401);
    });

    it('requires the CSRF token', async () => {
      const { jar } = await signIn(testApp, 'google', ada);
      await as(testApp, jar, 'delete', '/api/v1/me', { csrf: false }).expect(
        403,
      );
      expect(await users().count()).toBe(1);
    });
  });
});

describe('Authentication configuration (e2e)', () => {
  it('reports a provider that is not configured', async () => {
    const oauth = await startMockOAuthServer();
    const testApp = await createTestApp({
      ...oauth.env,
      GITHUB_CLIENT_ID: undefined,
      GITHUB_CLIENT_SECRET: undefined,
    });
    try {
      const providers = await request(testApp.app.getHttpServer())
        .get('/api/auth/providers')
        .expect(200);
      expect(providers.body).toEqual({ providers: ['google'] });

      const response = await request(testApp.app.getHttpServer()).get(
        '/api/auth/github',
      );
      expect(response.status).toBe(302);
      expect(response.headers['location']).toBe(
        'http://localhost:4200/login?error=provider_disabled',
      );
    } finally {
      await testApp.close();
      await oauth.close();
    }
  });

  it('rate limits the auth endpoints per client', async () => {
    const testApp = await createTestApp({ RATE_LIMIT_AUTH_PER_MINUTE: '3' });
    try {
      const server = testApp.app.getHttpServer();
      for (let i = 0; i < 3; i++) {
        await request(server).get('/api/auth/providers').expect(200);
      }
      const limited = await request(server)
        .get('/api/auth/providers')
        .expect(429);
      expect(limited.body.code).toBe('rate_limited');
      // When to come back, in the header clients look for: whole seconds,
      // no longer than the minute the budget is counted over.
      const retryAfter = Number(limited.headers['retry-after']);
      expect(retryAfter).toBeGreaterThanOrEqual(1);
      expect(retryAfter).toBeLessThanOrEqual(60);
      // Express routes paths without regard to case or a trailing slash, so
      // neither gets round the budget.
      for (const path of ['/api/AUTH/providers', '/api/auth/providers/']) {
        await request(server).get(path).expect(429);
      }
      // The tight auth budget does not apply to the rest of the API.
      await request(server).get('/api/health/live').expect(200);
    } finally {
      await testApp.close();
    }
  });
});
