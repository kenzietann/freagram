import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type {
  CollaboratorDto,
  CreateShareLinkDto,
  DiagramSharingDto,
  InvitationDto,
  InviteCollaboratorDto,
  InviteResultDto,
  ShareLinkDto,
  ShareRole,
} from '@freagram/shared';
import { SharingApi } from '../../core/api/sharing.api';
import { ConfirmService } from '../../core/ui/confirm-dialog';
import { ToastService } from '../../core/ui/toast';
import { ShareDialog } from './share-dialog';

const NOW = new Date('2026-06-01T12:00:00.000Z');

const collaborator = (
  overrides: Partial<CollaboratorDto> = {},
): CollaboratorDto => ({
  userId: 'u-bob',
  name: 'Bob Builder',
  email: 'bob@example.com',
  avatarUrl: null,
  role: 'viewer',
  addedAt: NOW.toISOString(),
  ...overrides,
});

const invitation = (overrides: Partial<InvitationDto> = {}): InvitationDto => ({
  id: 'inv-1',
  email: 'dave@example.com',
  role: 'viewer',
  createdAt: NOW.toISOString(),
  ...overrides,
});

const shareLink = (overrides: Partial<ShareLinkDto> = {}): ShareLinkDto => ({
  id: 'link-1',
  token: 'tok-1',
  url: 'https://freagram.test/s/tok-1',
  role: 'viewer',
  expiresAt: null,
  expired: false,
  createdAt: NOW.toISOString(),
  members: [],
  ...overrides,
});

function apiError(status: number, code: string, message: string) {
  return new HttpErrorResponse({
    status,
    statusText: 'x',
    error: { statusCode: status, code, message },
  });
}

/** An in-memory server: behaves like the real sharing endpoints. */
class FakeSharingApi {
  state: DiagramSharingDto = {
    owner: {
      userId: 'u-alice',
      name: 'Alice Owner',
      email: 'alice@example.com',
      avatarUrl: null,
    },
    collaborators: [],
    invitations: [],
    links: [],
  };
  /** Addresses that belong to an account. */
  accounts = new Map<string, { userId: string; name: string }>([
    ['bob@example.com', { userId: 'u-bob', name: 'Bob Builder' }],
  ]);
  failNext: HttpErrorResponse | null = null;
  readonly calls: Array<[string, ...unknown[]]> = [];
  private counter = 1;

  private step<T>(name: string, args: unknown[], result: () => T): Promise<T> {
    this.calls.push([name, ...args]);
    if (this.failNext) {
      const error = this.failNext;
      this.failNext = null;
      return Promise.reject(error);
    }
    return Promise.resolve(result());
  }

  overview(diagramId: string) {
    return this.step('overview', [diagramId], () =>
      structuredClone(this.state),
    );
  }

  invite(diagramId: string, body: InviteCollaboratorDto) {
    return this.step('invite', [diagramId, body], (): InviteResultDto => {
      const email = body.email.trim().toLowerCase();
      const account = this.accounts.get(email);
      if (account) {
        const added = collaborator({ ...account, email, role: body.role });
        this.state.collaborators = [
          ...this.state.collaborators.filter(
            (person) => person.userId !== added.userId,
          ),
          added,
        ];
        return { kind: 'collaborator', collaborator: added };
      }
      const saved = invitation({
        id: `inv-${this.counter++}`,
        email,
        role: body.role,
      });
      this.state.invitations = [...this.state.invitations, saved];
      return { kind: 'invitation', invitation: saved };
    });
  }

  setCollaboratorRole(diagramId: string, userId: string, role: ShareRole) {
    return this.step('setCollaboratorRole', [diagramId, userId, role], () => {
      const person = this.state.collaborators.find(
        (candidate) => candidate.userId === userId,
      );
      if (!person) throw new Error('no such collaborator');
      person.role = role;
      return { ...person };
    });
  }

  removeCollaborator(diagramId: string, userId: string) {
    return this.step('removeCollaborator', [diagramId, userId], () => {
      this.state.collaborators = this.state.collaborators.filter(
        (person) => person.userId !== userId,
      );
    });
  }

  setInvitationRole(diagramId: string, id: string, role: ShareRole) {
    return this.step('setInvitationRole', [diagramId, id, role], () => {
      const found = this.state.invitations.find((item) => item.id === id);
      if (!found) throw new Error('no such invitation');
      found.role = role;
      return { ...found };
    });
  }

  cancelInvitation(diagramId: string, id: string) {
    return this.step('cancelInvitation', [diagramId, id], () => {
      this.state.invitations = this.state.invitations.filter(
        (item) => item.id !== id,
      );
    });
  }

  createLink(diagramId: string, body: CreateShareLinkDto) {
    return this.step('createLink', [diagramId, body], () => {
      const id = `link-${this.counter++}`;
      const link = shareLink({
        id,
        token: `tok-${id}`,
        url: `https://freagram.test/s/tok-${id}`,
        role: body.role,
        expiresAt: body.expiresAt ?? null,
      });
      this.state.links = [...this.state.links, link];
      return link;
    });
  }

  revokeLink(diagramId: string, linkId: string) {
    return this.step('revokeLink', [diagramId, linkId], () => {
      this.state.links = this.state.links.filter((link) => link.id !== linkId);
    });
  }
}

describe('ShareDialog', () => {
  let fixture: ComponentFixture<ShareDialog>;
  let element: HTMLElement;
  let api: FakeSharingApi;
  let toasts: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };
  let confirmAnswer: boolean;
  let confirmations: Array<{ title: string; message: string }>;
  let closed: number;
  let clipboard: string[];

  async function open(
    prepare: (api: FakeSharingApi) => void = () => undefined,
  ) {
    api = new FakeSharingApi();
    prepare(api);
    toasts = { success: vi.fn(), error: vi.fn() };
    confirmAnswer = true;
    confirmations = [];
    closed = 0;
    clipboard = [];
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: {
        writeText: (text: string) => {
          clipboard.push(text);
          return Promise.resolve();
        },
      },
    });

    await TestBed.configureTestingModule({
      imports: [ShareDialog],
      providers: [
        {
          provide: DIALOG_DATA,
          useValue: { diagramId: 'd1', title: 'Launch plan' },
        },
        { provide: DialogRef, useValue: { close: () => closed++ } },
        { provide: SharingApi, useValue: api },
        { provide: ToastService, useValue: toasts },
        {
          provide: ConfirmService,
          useValue: {
            confirm: (options: { title: string; message: string }) => {
              confirmations.push(options);
              return Promise.resolve(confirmAnswer);
            },
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ShareDialog);
    element = fixture.nativeElement as HTMLElement;
    await settle();
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  /** Lets a click's whole chain of promises run, then redraws. */
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };
  const query = <T extends Element>(selector: string) => {
    const found = element.querySelector<T>(selector);
    if (!found) throw new Error(`nothing matches ${selector}`);
    return found;
  };
  const byLabel = <T extends Element>(label: string) =>
    query<T>(`[aria-label="${label}"]`);
  const people = () =>
    [...element.querySelectorAll('.people .person')].map((row) =>
      [
        row.querySelector('.person__name')?.textContent?.trim(),
        row.querySelector('.person__detail')?.textContent?.trim(),
        row.querySelector<HTMLSelectElement>('select')?.value ??
          row.querySelector('.person__role')?.textContent?.trim(),
      ].join(' | '),
    );
  const links = () => [
    ...element.querySelectorAll<HTMLElement>('.links .link'),
  ];
  const choose = async (select: HTMLSelectElement, value: string) => {
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await settle();
  };
  const typeEmail = async (value: string) => {
    const input = query<HTMLInputElement>('#invite-email');
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };
  const submit = async (form: string) => {
    query<HTMLFormElement>(form).dispatchEvent(
      new Event('submit', { cancelable: true }),
    );
    await settle();
  };
  const inviteError = () => query('#invite-error').textContent?.trim();

  it('shows who has access: the owner first', async () => {
    await open((server) => {
      server.state.collaborators = [collaborator({ role: 'editor' })];
      server.state.invitations = [invitation()];
    });
    expect(query('#share-title').textContent).toContain('Share “Launch plan”');
    expect(people()).toEqual([
      'Alice Owner (you) | alice@example.com | Owner',
      'Bob Builder | bob@example.com | editor',
      'dave@example.com | Invited — gets access on signing in with this address | viewer',
    ]);
    expect(element.querySelector('.empty')?.textContent).toContain(
      'No links yet',
    );
  });

  it('invites someone who has an account, as viewer by default', async () => {
    await open();
    await typeEmail('  Bob@Example.com ');
    await submit('form.invite');

    expect(api.calls.at(-1)).toEqual([
      'invite',
      'd1',
      { email: 'Bob@Example.com', role: 'viewer' },
    ]);
    expect(people()).toContain('Bob Builder | bob@example.com | viewer');
    expect(toasts.success).toHaveBeenCalledWith(
      'Bob Builder can now view this diagram',
    );
    // Ready for the next address.
    expect(query<HTMLInputElement>('#invite-email').value).toBe('');
  });

  it('invites with the chosen role', async () => {
    await open();
    await typeEmail('bob@example.com');
    await choose(query('#invite-role'), 'editor');
    await submit('form.invite');
    expect(api.calls.at(-1)?.[2]).toEqual({
      email: 'bob@example.com',
      role: 'editor',
    });
    expect(toasts.success).toHaveBeenCalledWith(
      'Bob Builder can now edit this diagram',
    );
  });

  it('keeps an invitation for an address without an account', async () => {
    await open();
    await typeEmail('newcomer@example.com');
    await submit('form.invite');
    expect(people()).toContain(
      'newcomer@example.com | Invited — gets access on signing in with this address | viewer',
    );
    expect(toasts.success).toHaveBeenCalledWith(
      'Invitation saved. newcomer@example.com gets access when they sign in.',
    );
  });

  it('does not list the same person twice when they are invited again', async () => {
    await open((server) => {
      server.state.collaborators = [collaborator()];
    });
    await typeEmail('bob@example.com');
    await choose(query('#invite-role'), 'editor');
    await submit('form.invite');
    expect(people()).toEqual([
      'Alice Owner (you) | alice@example.com | Owner',
      'Bob Builder | bob@example.com | editor',
    ]);
  });

  it.each(['', 'bob', 'bob@', 'bob@example', 'a@b.com, c@d.com'])(
    'refuses %j without calling the server',
    async (value) => {
      await open();
      await typeEmail(value);
      await submit('form.invite');
      expect(inviteError()).toContain('Enter an email address');
      expect(
        query<HTMLInputElement>('#invite-email').getAttribute('aria-invalid'),
      ).toBe('true');
      expect(api.calls.some(([name]) => name === 'invite')).toBe(false);

      // The message goes away as soon as the address is corrected.
      await typeEmail('bob@example.com');
      expect(inviteError()).toBe('');
    },
  );

  it("shows the server's reason when an invitation is refused", async () => {
    await open();
    api.failNext = apiError(
      400,
      'cannot_invite_owner',
      'That is the owner of this diagram, who already has full access',
    );
    await typeEmail('alice@example.com');
    await submit('form.invite');
    expect(inviteError()).toContain('already has full access');
    // The address stays so that it can be corrected.
    expect(query<HTMLInputElement>('#invite-email').value).toBe(
      'alice@example.com',
    );
    expect(people()).toHaveLength(1);
  });

  it("changes a collaborator's role", async () => {
    await open((server) => {
      server.state.collaborators = [collaborator()];
    });
    await choose(byLabel('What Bob Builder can do'), 'editor');
    expect(api.calls.at(-1)).toEqual([
      'setCollaboratorRole',
      'd1',
      'u-bob',
      'editor',
    ]);
    expect(people()[1]).toBe('Bob Builder | bob@example.com | editor');
  });

  it('puts the old role back when the change fails', async () => {
    await open((server) => {
      server.state.collaborators = [collaborator()];
    });
    api.failNext = apiError(500, 'internal_error', 'Something broke');
    await choose(byLabel('What Bob Builder can do'), 'editor');
    await settle();
    expect(toasts.error).toHaveBeenCalledWith('Something broke');
    expect(people()[1]).toBe('Bob Builder | bob@example.com | viewer');
  });

  it('removes a collaborator', async () => {
    await open((server) => {
      server.state.collaborators = [collaborator()];
    });
    byLabel<HTMLButtonElement>('Remove Bob Builder').click();
    await settle();
    expect(api.calls.at(-1)).toEqual(['removeCollaborator', 'd1', 'u-bob']);
    expect(people()).toEqual(['Alice Owner (you) | alice@example.com | Owner']);
    expect(toasts.success).toHaveBeenCalledWith(
      'Bob Builder no longer has access',
    );
  });

  it('changes and cancels a pending invitation', async () => {
    await open((server) => {
      server.state.invitations = [invitation()];
    });
    await choose(byLabel('What dave@example.com will be able to do'), 'editor');
    expect(api.calls.at(-1)).toEqual([
      'setInvitationRole',
      'd1',
      'inv-1',
      'editor',
    ]);

    byLabel<HTMLButtonElement>(
      'Cancel the invitation for dave@example.com',
    ).click();
    await settle();
    expect(api.calls.at(-1)).toEqual(['cancelInvitation', 'd1', 'inv-1']);
    expect(people()).toHaveLength(1);
  });

  it("copies the diagram's own address for invited people", async () => {
    await open();
    [...element.querySelectorAll<HTMLButtonElement>('.link-button')]
      .find((button) => button.textContent?.includes("diagram's address"))
      ?.click();
    await settle();
    expect(clipboard).toEqual([`${window.location.origin}/d/d1`]);
  });

  it('creates a view link that never expires by default', async () => {
    await open();
    await submit('form.new-link');
    expect(api.calls.at(-1)).toEqual([
      'createLink',
      'd1',
      { role: 'viewer', expiresAt: null },
    ]);
    expect(links()).toHaveLength(1);
    expect(links()[0].textContent).toContain('Can view');
    expect(links()[0].textContent).toContain('Never expires');
    expect(
      links()[0].querySelector<HTMLInputElement>('.link__url')?.value,
    ).toBe('https://freagram.test/s/tok-link-1');
    expect(toasts.success).toHaveBeenCalledWith(
      'Link created. Anyone who has it can view.',
    );
  });

  it('creates an edit link with an expiry preset', async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    await open();
    await choose(query('#link-role'), 'editor');
    await choose(query('#link-expiry'), '168');
    await submit('form.new-link');

    expect(api.calls.at(-1)).toEqual([
      'createLink',
      'd1',
      { role: 'editor', expiresAt: '2026-06-08T12:00:00.000Z' },
    ]);
    expect(links()[0].textContent).toContain('Can edit');
    expect(links()[0].textContent).toContain('Expires Jun 8, 2026');
  });

  it('creates a link that lasts through a chosen day', async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    await open();
    expect(element.querySelector('#link-date')).toBeNull();
    await choose(query('#link-expiry'), 'custom');

    // No date yet: say so instead of creating something unintended.
    await submit('form.new-link');
    expect(element.textContent).toContain('Choose a date in the future');
    expect(api.calls.some(([name]) => name === 'createLink')).toBe(false);

    const date = query<HTMLInputElement>('#link-date');
    expect(date.min).toBe('2026-06-02');
    date.value = '2026-07-15';
    date.dispatchEvent(new Event('input'));
    await settle();
    await submit('form.new-link');
    const [, , body] = api.calls.at(-1) as [string, string, CreateShareLinkDto];
    expect(new Date(body.expiresAt as string)).toEqual(
      new Date('2026-07-15T23:59:59'),
    );
  });

  it('copies a link', async () => {
    await open((server) => {
      server.state.links = [shareLink()];
    });
    const copy = [...links()[0].querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Copy'),
    );
    copy?.click();
    await settle();
    expect(clipboard).toEqual(['https://freagram.test/s/tok-1']);
    expect(copy?.textContent).toContain('Copied');
    expect(toasts.success).toHaveBeenCalledWith('Link copied');
  });

  it('copies Markdown for a picture of a view link, never of an edit link', async () => {
    await open((server) => {
      server.state.links = [
        shareLink(),
        shareLink({ id: 'link-2', token: 'tok-2', role: 'editor' }),
      ];
    });
    const embed = (row: Element) =>
      [...row.querySelectorAll('button')].find((button) =>
        button.textContent?.includes('Embed'),
      );
    expect(embed(links()[1])).toBeUndefined();
    embed(links()[0])?.click();
    await settle();
    expect(clipboard).toEqual([
      '[![Launch plan](https://freagram.test/api/v1/shared/tok-1/image.svg)](https://freagram.test/s/tok-1)',
    ]);
    // (Its own button says so; the link's "Copy" stays as it is.)
    const labels = [...links()[0].querySelectorAll('button')].map((button) =>
      button.textContent?.trim(),
    );
    expect(labels).toContain('Copied');
    expect(labels).toContain('Copy');
  });

  it('marks an expired link and does not offer to copy it', async () => {
    await open((server) => {
      server.state.links = [
        shareLink({ expiresAt: '2026-01-01T00:00:00.000Z', expired: true }),
      ];
    });
    expect(links()[0].classList).toContain('is-expired');
    expect(links()[0].textContent).toContain('no longer works');
    const copy = [...links()[0].querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Copy'),
    );
    expect(copy?.disabled).toBe(true);
  });

  it('says who opened the diagram through a link', async () => {
    await open((server) => {
      server.state.links = [
        shareLink({
          role: 'editor',
          members: [
            {
              userId: 'u-carol',
              name: 'Carol',
              avatarUrl: null,
              joinedAt: NOW.toISOString(),
            },
            {
              userId: 'u-dan',
              name: 'Dan',
              avatarUrl: null,
              joinedAt: NOW.toISOString(),
            },
          ],
        }),
      ];
    });
    expect(links()[0].querySelector('.link__members')?.textContent).toContain(
      'Opened in their account by Carol, Dan',
    );
  });

  it('revokes a link only after confirmation', async () => {
    await open((server) => {
      server.state.links = [
        shareLink({
          members: [
            {
              userId: 'u-carol',
              name: 'Carol',
              avatarUrl: null,
              joinedAt: NOW.toISOString(),
            },
          ],
        }),
      ];
    });

    confirmAnswer = false;
    byLabel<HTMLButtonElement>('Revoke the Can view link').click();
    await settle();
    expect(confirmations[0].title).toBe('Revoke this link?');
    expect(confirmations[0].message).toContain(
      'including the person who opened the diagram in their account',
    );
    expect(api.calls.some(([name]) => name === 'revokeLink')).toBe(false);
    expect(links()).toHaveLength(1);

    confirmAnswer = true;
    byLabel<HTMLButtonElement>('Revoke the Can view link').click();
    await settle();
    expect(api.calls.at(-1)).toEqual(['revokeLink', 'd1', 'link-1']);
    expect(links()).toHaveLength(0);
    expect(toasts.success).toHaveBeenCalledWith('Link revoked');
  });

  it('offers a retry when the sharing settings cannot be loaded', async () => {
    await open((server) => {
      server.failNext = apiError(500, 'internal_error', 'boom');
    });
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Could not load who this diagram is shared with',
    );
    expect(element.querySelector('form.invite')).toBeNull();

    query<HTMLButtonElement>('.link-button').click();
    await settle();
    expect(element.querySelector('form.invite')).not.toBeNull();
    expect(people()).toHaveLength(1);
  });

  it('closes with Done and with the close button', async () => {
    await open();
    byLabel<HTMLButtonElement>('Close').click();
    [
      ...element.querySelectorAll<HTMLButtonElement>(
        '.fg-dialog__footer button',
      ),
    ]
      .find((button) => button.textContent?.trim() === 'Done')
      ?.click();
    expect(closed).toBe(2);
  });
});
