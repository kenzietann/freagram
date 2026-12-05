import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  Injectable,
  effect,
  inject,
  type WritableSignal,
  signal,
  viewChild,
} from '@angular/core';
import {
  type CollaboratorDto,
  type DiagramSharingDto,
  type InvitationDto,
  MAX_EMAIL_LENGTH,
  SHARE_LINK_EXPIRY_PRESETS,
  SHARE_ROLES,
  SHARE_ROLE_LABELS,
  type ShareLinkDto,
  type ShareRole,
  looksLikeEmail,
} from '@freagram/shared';
import { Check, Code, Copy, Link, Mail, X } from 'lucide';
import { apiErrorMessage } from '../../core/api/api-error';
import { SharingApi } from '../../core/api/sharing.api';
import { Avatar } from '../../core/ui/avatar';
import { ConfirmService } from '../../core/ui/confirm-dialog';
import { focusOrigin } from '../../core/ui/dialog-focus';
import { Icon } from '../../core/ui/icon';
import { ToastService } from '../../core/ui/toast';
import { I18n, msg } from '../../core/i18n/i18n.service';
import { LocalDatePipe } from '../../core/i18n/local-date.pipe';

export interface ShareDialogData {
  diagramId: string;
  title: string;
}

const HOUR_MS = 60 * 60 * 1000;
const COPIED_FEEDBACK_MS = 2000;

function isShareRole(value: string): value is ShareRole {
  return (SHARE_ROLES as readonly string[]).includes(value);
}

/** `2026-12-31` for a local date. */
function toDateInputValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Who can open a diagram: people invited by email, and links. Only the owner
 * gets to see this dialog.
 */
/** What is said once someone has been given access, by role. */
const ADDED_TOASTS: Record<ShareRole, string> = {
  editor: msg('{name} can now edit this diagram'),
  commenter: msg('{name} can now comment on this diagram'),
  viewer: msg('{name} can now view this diagram'),
};
const LINK_TOASTS: Record<ShareRole, string> = {
  editor: msg('Link created. Signed-in people who have it can edit.'),
  commenter: msg('Link created. Signed-in people who have it can comment.'),
  viewer: msg('Link created. Anyone who has it can view.'),
};

@Component({
  selector: 'fg-share-dialog',
  imports: [Icon, Avatar, LocalDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './share-dialog.html',
  styleUrl: './share-dialog.scss',
})
export class ShareDialog {
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly data = inject<ShareDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly api = inject(SharingApi);
  private readonly toasts = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  private readonly emailInput =
    viewChild<ElementRef<HTMLInputElement>>('emailInput');
  private readonly createLinkButton =
    viewChild<ElementRef<HTMLButtonElement>>('createLinkButton');

  protected readonly icons = {
    close: X,
    mail: Mail,
    link: Link,
    copy: Copy,
    embed: Code,
    check: Check,
    remove: X,
  };
  protected readonly roles = SHARE_ROLES;
  protected readonly roleLabels = SHARE_ROLE_LABELS;
  protected readonly maxEmailLength = MAX_EMAIL_LENGTH;
  protected readonly expiryPresets = SHARE_LINK_EXPIRY_PRESETS.map(
    (preset) => ({
      value: preset.hours === null ? 'never' : String(preset.hours),
      label:
        preset.hours === null ? 'Never expires' : `Expires in ${preset.label}`,
    }),
  );
  /** Earliest date a custom expiry can be set to. */
  protected readonly tomorrow = toDateInputValue(
    new Date(Date.now() + 24 * HOUR_MS),
  );

  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly sharing = signal<DiagramSharingDto | null>(null);

  // Invite form
  protected readonly email = signal('');
  protected readonly inviteRole = signal<ShareRole>('viewer');
  protected readonly inviting = signal(false);
  protected readonly inviteError = signal<string | null>(null);

  /** From a select, which only knows strings: anything else is ignored. */
  protected chooseRole(role: WritableSignal<ShareRole>, value: string): void {
    if (isShareRole(value)) role.set(value);
  }

  // New link form
  protected readonly linkRole = signal<ShareRole>('viewer');
  protected readonly expiry = signal('never');
  protected readonly customDate = signal('');
  protected readonly creatingLink = signal(false);
  protected readonly linkError = signal<string | null>(null);

  /** Rows with a request in flight: their controls are disabled meanwhile. */
  protected readonly busy = signal<ReadonlySet<string>>(new Set());
  /** The link whose address was just copied. */
  protected readonly copied = signal<string | null>(null);

  constructor() {
    void this.load();
    // The form only exists once the list has loaded, which is after the
    // dialog decided where to put the focus: move it to the form's first
    // field as soon as there is one.
    let focused = false;
    effect(() => {
      const input = this.emailInput();
      if (!input || focused) return;
      focused = true;
      input.nativeElement.focus();
    });
  }

  protected async load(): Promise<void> {
    this.status.set('loading');
    try {
      this.sharing.set(await this.api.overview(this.data.diagramId));
      this.status.set('ready');
    } catch {
      this.status.set('error');
    }
  }

  // --- People ------------------------------------------------------------------------
  protected async invite(event: Event): Promise<void> {
    event.preventDefault();
    if (this.inviting()) return;
    const email = this.email().trim();
    if (!looksLikeEmail(email)) {
      this.inviteError.set('Enter an email address, like name@example.com.');
      this.emailInput()?.nativeElement.focus();
      return;
    }
    this.inviting.set(true);
    this.inviteError.set(null);
    try {
      const result = await this.api.invite(this.data.diagramId, {
        email,
        role: this.inviteRole(),
      });
      if (result.kind === 'collaborator') {
        const added = result.collaborator;
        this.patch((sharing) => ({
          ...sharing,
          collaborators: [
            ...sharing.collaborators.filter(
              (person) => person.userId !== added.userId,
            ),
            added,
          ],
          invitations: sharing.invitations.filter(
            (invitation) => invitation.email !== added.email,
          ),
        }));
        this.toasts.success(
          this.t(ADDED_TOASTS[added.role], { name: added.name }),
        );
      } else {
        const saved = result.invitation;
        this.patch((sharing) => ({
          ...sharing,
          invitations: [
            ...sharing.invitations.filter(
              (invitation) => invitation.id !== saved.id,
            ),
            saved,
          ],
        }));
        this.toasts.success(
          this.t('Invitation saved. {email} gets access when they sign in.', {
            email: saved.email,
          }),
        );
      }
      this.email.set('');
    } catch (error) {
      this.inviteError.set(
        apiErrorMessage(error, msg('Could not invite that person.')),
      );
    } finally {
      this.inviting.set(false);
      this.emailInput()?.nativeElement.focus();
    }
  }

  protected async setCollaboratorRole(
    person: CollaboratorDto,
    select: HTMLSelectElement,
  ): Promise<void> {
    const value = select.value;
    if (!isShareRole(value) || value === person.role) return;
    await this.withRow(
      person.userId,
      async () => {
        const updated = await this.api.setCollaboratorRole(
          this.data.diagramId,
          person.userId,
          value,
        );
        this.patch((sharing) => ({
          ...sharing,
          collaborators: sharing.collaborators.map((current) =>
            current.userId === updated.userId ? updated : current,
          ),
        }));
      },
      this.t('Could not change what {name} can do.', { name: person.name }),
      // The control must not keep showing a choice that was not applied.
      () => (select.value = person.role),
    );
  }

  protected async removeCollaborator(person: CollaboratorDto): Promise<void> {
    await this.withRow(
      person.userId,
      async () => {
        await this.api.removeCollaborator(this.data.diagramId, person.userId);
        this.patch((sharing) => ({
          ...sharing,
          collaborators: sharing.collaborators.filter(
            (current) => current.userId !== person.userId,
          ),
          // Removing a person also takes them off every link they joined.
          links: sharing.links.map((link) => ({
            ...link,
            members: link.members.filter(
              (member) => member.userId !== person.userId,
            ),
          })),
        }));
        this.toasts.success(
          this.t('{name} no longer has access', { name: person.name }),
        );
        this.emailInput()?.nativeElement.focus();
      },
      this.t('Could not remove {name}.', { name: person.name }),
    );
  }

  protected async setInvitationRole(
    invitation: InvitationDto,
    select: HTMLSelectElement,
  ): Promise<void> {
    const value = select.value;
    if (!isShareRole(value) || value === invitation.role) return;
    await this.withRow(
      invitation.id,
      async () => {
        const updated = await this.api.setInvitationRole(
          this.data.diagramId,
          invitation.id,
          value,
        );
        this.patch((sharing) => ({
          ...sharing,
          invitations: sharing.invitations.map((current) =>
            current.id === updated.id ? updated : current,
          ),
        }));
      },
      'Could not change the invitation.',
      () => (select.value = invitation.role),
    );
  }

  protected async cancelInvitation(invitation: InvitationDto): Promise<void> {
    await this.withRow(
      invitation.id,
      async () => {
        await this.api.cancelInvitation(this.data.diagramId, invitation.id);
        this.patch((sharing) => ({
          ...sharing,
          invitations: sharing.invitations.filter(
            (current) => current.id !== invitation.id,
          ),
        }));
        this.toasts.success(
          this.t('Invitation for {email} cancelled', {
            email: invitation.email,
          }),
        );
        this.emailInput()?.nativeElement.focus();
      },
      'Could not cancel the invitation.',
    );
  }

  /** The address of the diagram itself: works for everyone listed here. */
  protected copyDiagramAddress(): Promise<void> {
    return this.copyText(
      `${window.location.origin}/d/${this.data.diagramId}`,
      'Address copied. It works for the people listed here.',
    );
  }

  // --- Links -------------------------------------------------------------------------
  protected async createLink(event: Event): Promise<void> {
    event.preventDefault();
    if (this.creatingLink()) return;
    const expiresAt = this.chosenExpiry();
    if (expiresAt === undefined) {
      this.linkError.set('Choose a date in the future for the link to expire.');
      return;
    }
    this.creatingLink.set(true);
    this.linkError.set(null);
    try {
      const link = await this.api.createLink(this.data.diagramId, {
        role: this.linkRole(),
        expiresAt,
      });
      this.patch((sharing) => ({
        ...sharing,
        links: [...sharing.links, link],
      }));
      this.toasts.success(LINK_TOASTS[link.role]);
    } catch (error) {
      this.linkError.set(
        apiErrorMessage(error, msg('Could not create the link.')),
      );
    } finally {
      this.creatingLink.set(false);
    }
  }

  /**
   * Markdown for a picture of the diagram that follows its latest version,
   * linking to the link's page: for a README, a wiki, docs.
   */
  protected async copyEmbed(link: ShareLinkDto): Promise<void> {
    const image = new URL(
      `/api/v1/shared/${encodeURIComponent(link.token)}/image.svg`,
      link.url,
    ).href;
    const title = this.data.title.replace(/[[\]\\]/g, '\\$&');
    await this.copyText(
      `[![${title}](${image})](${link.url})`,
      msg('Markdown copied. The picture shows the latest version, to anyone.'),
    );
    this.copied.set(`embed:${link.id}`);
    setTimeout(() => {
      if (this.copied() === `embed:${link.id}`) this.copied.set(null);
    }, COPIED_FEEDBACK_MS);
  }

  protected async copyLink(link: ShareLinkDto): Promise<void> {
    await this.copyText(link.url, 'Link copied');
    this.copied.set(link.id);
    setTimeout(() => {
      if (this.copied() === link.id) this.copied.set(null);
    }, COPIED_FEEDBACK_MS);
  }

  protected async revokeLink(link: ShareLinkDto): Promise<void> {
    const joined = link.members.length;
    const confirmed = await this.confirm.confirm({
      title: msg('Revoke this link?'),
      message:
        msg('It stops working immediately for everyone who has it') +
        (joined > 0
          ? `, including the ${joined === 1 ? 'person' : `${joined} people`} who opened the diagram in their account with it.`
          : '.') +
        ' You can create a new link at any time.',
      confirmLabel: msg('Revoke link'),
      danger: true,
    });
    if (!confirmed) return;
    await this.withRow(
      link.id,
      async () => {
        await this.api.revokeLink(this.data.diagramId, link.id);
        this.patch((sharing) => ({
          ...sharing,
          links: sharing.links.filter((current) => current.id !== link.id),
        }));
        this.toasts.success(msg('Link revoked'));
        // The row (and the button that had focus) is gone.
        this.createLinkButton()?.nativeElement.focus();
      },
      'Could not revoke the link.',
    );
  }

  protected memberNames(link: ShareLinkDto): string {
    return link.members.map((member) => member.name).join(', ');
  }

  // --- Helpers -----------------------------------------------------------------------
  /**
   * The expiry the form asks for: an ISO time, null for "never", or
   * undefined if the custom date is missing or not in the future.
   */
  private chosenExpiry(): string | null | undefined {
    const choice = this.expiry();
    if (choice === 'never') return null;
    if (choice === 'custom') {
      const date = this.customDate();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
      // The link works through the end of that day, in the owner's time zone.
      const end = new Date(`${date}T23:59:59`);
      return Number.isNaN(end.getTime()) || end.getTime() <= Date.now()
        ? undefined
        : end.toISOString();
    }
    return new Date(Date.now() + Number(choice) * HOUR_MS).toISOString();
  }

  private patch(change: (sharing: DiagramSharingDto) => DiagramSharingDto) {
    this.sharing.update((sharing) => (sharing ? change(sharing) : sharing));
  }

  /**
   * Runs one row's action with its controls disabled meanwhile. On failure
   * the user is told, `undo` puts the row's control back, and the list is
   * reloaded in case it no longer matches the server.
   */
  private async withRow(
    id: string,
    action: () => Promise<void>,
    fallback: string,
    undo?: () => void,
  ): Promise<void> {
    if (this.busy().has(id)) return;
    this.busy.update((busy) => new Set(busy).add(id));
    try {
      await action();
    } catch (error) {
      this.toasts.error(apiErrorMessage(error, fallback));
      undo?.();
      void this.refresh();
    } finally {
      this.busy.update((busy) => {
        const next = new Set(busy);
        next.delete(id);
        return next;
      });
    }
  }

  /** Reloads quietly, keeping the dialog as it is if that fails. */
  private async refresh(): Promise<void> {
    try {
      this.sharing.set(await this.api.overview(this.data.diagramId));
    } catch {
      // Keep what is on screen.
    }
  }

  private async copyText(text: string, done: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toasts.success(done);
    } catch {
      this.toasts.error(
        msg('Could not copy. Select the text and copy it by hand.'),
      );
    }
  }
}

@Injectable({ providedIn: 'root' })
export class ShareDialogService {
  private readonly dialog = inject(Dialog);

  open(data: ShareDialogData): void {
    this.dialog.open<void>(ShareDialog, {
      data,
      backdropClass: 'fg-dialog-backdrop',
      panelClass: ['fg-dialog-panel', 'fg-dialog-panel--medium'],
      restoreFocus: focusOrigin(),
      ariaLabelledBy: 'share-title',
      // While the list loads, the dialog itself holds the focus.
      autoFocus: 'dialog',
    });
  }
}
