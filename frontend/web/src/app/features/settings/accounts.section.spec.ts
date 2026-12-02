import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import type { ConnectedAccountDto, MeDto } from '@freagram/shared';
import { of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { AccountsSection } from './accounts.section';

function me(accounts: ConnectedAccountDto[]): MeDto {
  return {
    user: {
      id: 'u1',
      email: 'ada@example.com',
      name: 'Ada',
      username: null,
      hasPassword: false,
      emailVerified: true,
      avatarUrl: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    accounts,
    auth: { kind: 'session' },
  };
}

const google: ConnectedAccountDto = {
  provider: 'google',
  email: 'ada@example.com',
  connectedAt: '2026-01-01T00:00:00.000Z',
};
const github: ConnectedAccountDto = {
  provider: 'github',
  email: 'ada@work.example',
  connectedAt: '2026-02-01T00:00:00.000Z',
};

async function render(
  accounts: ConnectedAccountDto[],
  query: Record<string, string> = {},
) {
  await TestBed.configureTestingModule({
    imports: [AccountsSection],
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

  const backend = TestBed.inject(HttpTestingController);
  const auth = TestBed.inject(AuthService);
  const loading = auth.load();
  backend.expectOne('/api/v1/me').flush(me(accounts));
  await loading;

  const fixture = TestBed.createComponent(AccountsSection);
  fixture.detectChanges();
  backend
    .expectOne('/api/auth/providers')
    .flush({ providers: ['github', 'google'] });
  await fixture.whenStable();
  fixture.detectChanges();
  return { element: fixture.nativeElement as HTMLElement, backend };
}

describe('AccountsSection', () => {
  it('will not let the only sign-in method be disconnected', async () => {
    const { element } = await render([google]);
    const disconnect = element.querySelector<HTMLButtonElement>(
      'button[aria-label="Disconnect Google"]',
    );
    expect(disconnect?.disabled).toBe(true);
    // The other provider can be connected through the API's link flow.
    expect(
      element
        .querySelector('a[aria-label="Connect GitHub"]')
        ?.getAttribute('href'),
    ).toBe('/api/auth/github/link');
  });

  it('allows disconnecting when two providers are connected', async () => {
    const { element } = await render([google, github]);
    const buttons = element.querySelectorAll<HTMLButtonElement>(
      'button[aria-label^="Disconnect"]',
    );
    expect(buttons).toHaveLength(2);
    expect([...buttons].every((button) => !button.disabled)).toBe(true);
    expect(element.textContent).toContain('ada@work.example');
  });

  it('reports the outcome of a connect attempt', async () => {
    const failed = await render([google], { error: 'account_in_use' });
    expect(
      failed.element.querySelector('[role="alert"]')?.textContent,
    ).toContain('already connected to a different Freagram user');
  });

  it('confirms a successful connection', async () => {
    const connected = await render([google, github], { connected: 'github' });
    expect(
      connected.element.querySelector('[role="status"]')?.textContent,
    ).toContain('GitHub is now connected');
  });
});
