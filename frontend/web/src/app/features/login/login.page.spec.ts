import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { of } from 'rxjs';
import { LoginPage } from './login.page';

async function render(query: Record<string, string> = {}) {
  await TestBed.configureTestingModule({
    imports: [LoginPage],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: { queryParamMap: of(convertToParamMap(query)) },
      },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(LoginPage);
  const backend = TestBed.inject(HttpTestingController);
  fixture.detectChanges();
  return { fixture, backend };
}

async function respond(
  fixture: ComponentFixture<LoginPage>,
  backend: HttpTestingController,
  providers: string[],
) {
  backend.expectOne('/api/auth/providers').flush({ providers });
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('LoginPage', () => {
  it('offers the providers the server has enabled', async () => {
    const { fixture, backend } = await render();
    const element = await respond(fixture, backend, ['github', 'google']);

    const links = [
      ...element.querySelectorAll<HTMLAnchorElement>('a.provider'),
    ];
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      'Continue with GitHub',
      'Continue with Google',
    ]);
    expect(links[0].getAttribute('href')).toBe('/api/auth/github');
    expect(links[1].getAttribute('href')).toBe('/api/auth/google');
  });

  it('carries a safe return path through sign-in', async () => {
    const { fixture, backend } = await render({ returnTo: '/d/abc?tab=1' });
    const element = await respond(fixture, backend, ['google']);
    expect(element.querySelector('a.provider')?.getAttribute('href')).toBe(
      '/api/auth/google?returnTo=%2Fd%2Fabc%3Ftab%3D1',
    );
  });

  it.each(['https://evil.example', '//evil.example', '/\\evil'])(
    'drops the unsafe return path %s',
    async (returnTo) => {
      const { fixture, backend } = await render({ returnTo });
      const element = await respond(fixture, backend, ['google']);
      expect(element.querySelector('a.provider')?.getAttribute('href')).toBe(
        '/api/auth/google',
      );
    },
  );

  it('explains a failed sign-in', async () => {
    const { fixture, backend } = await render({ error: 'email_unverified' });
    const element = await respond(fixture, backend, ['google']);
    const alert = element.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('not verified');
  });

  it('never renders an unknown error code verbatim', async () => {
    const { fixture, backend } = await render({
      error: '<img src=x onerror=alert(1)>',
    });
    const element = await respond(fixture, backend, ['google']);
    const alert = element.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('did not complete');
    expect(element.querySelector('img[src="x"]')).toBeNull();
  });

  it('tells the user when their session expired', async () => {
    const { fixture, backend } = await render({ reason: 'expired' });
    const element = await respond(fixture, backend, ['google']);
    expect(element.querySelector('[role="status"]')?.textContent).toContain(
      'session expired',
    );
  });

  it('still offers a password when no provider is configured', async () => {
    const { fixture, backend } = await render();
    const element = await respond(fixture, backend, []);
    expect(element.querySelector('a.provider')).toBeNull();
    expect(element.querySelector('input[name="identifier"]')).not.toBeNull();
    expect(element.querySelector('input[type="password"]')).not.toBeNull();
  });

  it('offers a retry when the API cannot be reached', async () => {
    const { fixture, backend } = await render();
    backend.expectOne('/api/auth/providers').error(new ProgressEvent('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Cannot reach',
    );
    expect(element.querySelector('.link-button')).not.toBeNull();
  });

  describe('signing up', () => {
    async function signUpPage(query: Record<string, string> = {}) {
      const { fixture, backend } = await render(query);
      fixture.componentRef.setInput('mode', 'signup');
      const element = await respond(fixture, backend, ['google']);
      const box = element.querySelector<HTMLInputElement>(
        'input[name="acceptPrivacy"]',
      );
      return { fixture, backend, element, box: box as HTMLInputElement };
    }

    it('asks to agree to the privacy policy, linked', async () => {
      const { element, box } = await signUpPage();
      expect(box.required).toBe(true);
      expect(box.checked).toBe(false);
      expect(element.querySelector('.agree a')?.getAttribute('href')).toBe(
        '/privacy',
      );
    });

    it('keeps Google and GitHub waiting for the box', async () => {
      const { fixture, element, box } = await signUpPage();
      const waiting =
        element.querySelector<HTMLButtonElement>('button.provider');
      expect(waiting?.disabled).toBe(true);
      expect(element.querySelector('a.provider')).toBeNull();

      box.click();
      fixture.detectChanges();
      expect(element.querySelector('button.provider')).toBeNull();
      expect(element.querySelector('a.provider')?.getAttribute('href')).toBe(
        '/api/auth/google?privacy=accepted',
      );
    });

    it('sends the agreement with a password sign-up', async () => {
      const { fixture, backend, element, box } = await signUpPage();
      const fill = (name: string, value: string) => {
        const input = element.querySelector<HTMLInputElement>(
          `input[name="${name}"]`,
        ) as HTMLInputElement;
        input.value = value;
      };
      fill('name', 'Grace Hopper');
      fill('username', 'grace');
      fill('email', 'grace@example.com');
      fill('password', 'a long enough password');
      box.click();
      fixture.detectChanges();
      element
        .querySelector('form')
        ?.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
      const request = backend.expectOne('/api/auth/password/signup');
      expect(request.request.body).toMatchObject({
        username: 'grace',
        acceptPrivacy: true,
      });
    });

    it('explains why Google or GitHub sent someone back', async () => {
      const { element } = await signUpPage({ error: 'privacy_required' });
      expect(element.querySelector('[role="alert"]')?.textContent).toContain(
        'tick the privacy policy box',
      );
      expect(element.querySelector('.agree.is-asked')).not.toBeNull();
    });
  });
});
