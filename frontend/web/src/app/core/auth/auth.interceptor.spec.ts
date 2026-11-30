import {
  HttpClient,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    document.cookie = 'fg_csrf=test-token; path=/';
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => {
    backend.verify();
    document.cookie = 'fg_csrf=; path=/; max-age=0';
  });

  /** Lets the promise-based refresh hand over to the next request. */
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  it('renews the session on 401 and replays the request once', async () => {
    const result = firstValueFrom(http.get('/api/v1/diagrams'));

    backend
      .expectOne('/api/v1/diagrams')
      .flush({ code: 'unauthenticated' }, { status: 401, statusText: 'x' });
    await settle();
    backend.expectOne('/api/auth/refresh').flush({ ok: true });
    await settle();
    backend.expectOne('/api/v1/diagrams').flush({ items: [] });

    await expect(result).resolves.toEqual({ items: [] });
  });

  it('shares one refresh between concurrent failures', async () => {
    const a = firstValueFrom(http.get('/api/v1/a'));
    const b = firstValueFrom(http.get('/api/v1/b'));

    backend
      .expectOne('/api/v1/a')
      .flush(null, { status: 401, statusText: 'x' });
    backend
      .expectOne('/api/v1/b')
      .flush(null, { status: 401, statusText: 'x' });
    await settle();
    backend.expectOne('/api/auth/refresh').flush({ ok: true });
    await settle();
    backend.expectOne('/api/v1/a').flush('a');
    backend.expectOne('/api/v1/b').flush('b');

    await expect(Promise.all([a, b])).resolves.toEqual(['a', 'b']);
  });

  it('ends the session when the refresh fails', async () => {
    const expired = vi
      .spyOn(auth, 'sessionExpired')
      .mockResolvedValue(undefined);
    const result = firstValueFrom(http.get('/api/v1/diagrams'));

    backend
      .expectOne('/api/v1/diagrams')
      .flush(null, { status: 401, statusText: 'x' });
    await settle();
    backend
      .expectOne('/api/auth/refresh')
      .flush(null, { status: 401, statusText: 'x' });

    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(expired).toHaveBeenCalledOnce();
  });

  it('does not ask the server to renew when there is no session cookie', async () => {
    document.cookie = 'fg_csrf=; path=/; max-age=0';
    // Attach the expectation before the rejection can happen.
    const rejected = expect(
      firstValueFrom(http.get('/api/v1/me')),
    ).rejects.toMatchObject({ status: 401 });
    backend
      .expectOne('/api/v1/me')
      .flush(null, { status: 401, statusText: 'x' });
    await settle();
    backend.expectNone('/api/auth/refresh');
    await rejected;
  });

  it('does not loop when the replayed request is rejected again', async () => {
    const result = firstValueFrom(http.get('/api/v1/diagrams'));
    backend
      .expectOne('/api/v1/diagrams')
      .flush(null, { status: 401, statusText: 'x' });
    await settle();
    backend.expectOne('/api/auth/refresh').flush({ ok: true });
    await settle();
    backend
      .expectOne('/api/v1/diagrams')
      .flush(null, { status: 401, statusText: 'x' });

    await expect(result).rejects.toMatchObject({ status: 401 });
  });

  it('never tries to renew for the auth endpoints themselves', async () => {
    const result = firstValueFrom(http.post('/api/auth/refresh', null));
    backend
      .expectOne('/api/auth/refresh')
      .flush(null, { status: 401, statusText: 'x' });
    await expect(result).rejects.toMatchObject({ status: 401 });
  });

  it('leaves other errors and other origins alone', async () => {
    const forbidden = firstValueFrom(http.get('/api/v1/diagrams/1'));
    backend
      .expectOne('/api/v1/diagrams/1')
      .flush(null, { status: 403, statusText: 'x' });
    await expect(forbidden).rejects.toMatchObject({ status: 403 });

    const external = firstValueFrom(
      http.get('https://api.anthropic.com/v1/messages'),
    );
    backend
      .expectOne('https://api.anthropic.com/v1/messages')
      .flush(null, { status: 401, statusText: 'x' });
    await expect(external).rejects.toMatchObject({ status: 401 });
  });
});
