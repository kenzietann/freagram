import {
  BadRequestException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  type CollaboratorDto,
  type DiagramSharingDto,
  type InvitationDto,
  type InviteResultDto,
  type JoinedDiagramDto,
  MAX_SHARE_LINK_LIFETIME_DAYS,
  type ShareLinkDto,
  type ShareLinkMemberDto,
  type ShareRole,
  type SharedDiagramDto,
} from '@freagram/shared';
import { DataSource, In, IsNull } from 'typeorm';
import type { Principal } from '../auth/principal';
import { randomToken } from '../common/crypto';
import { AppConfig } from '../config/app-config';
import { invitationEmail } from '../email/email-templates';
import { EmailService } from '../email/email.service';
import {
  Collaborator,
  type Diagram,
  DiagramInvitation,
  ShareLink,
  ShareLinkMember,
  User,
  normalizeEmail,
} from '../database/entities';
import { DiagramAccessService } from '../diagrams/diagram-access.service';
import { LiveDocuments } from '../live/live-documents';
import { RedisService } from '../redis/redis.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The window the invitation email limits count in (see mailInvitation). */
const INVITE_MAIL_WINDOW_SECONDS = 24 * 60 * 60;
export const INVITE_MAILS_PER_ADDRESS = 10;
export const INVITE_MAILS_PER_SENDER = 50;
/** Share tokens are 32 random bytes in base64url: 43 characters. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;
/** How long revoked and expired links are kept before they are purged. */
const DEAD_LINK_RETENTION_DAYS = 30;

function shareLinkNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'share_link_not_found',
    message: 'This share link does not exist',
  });
}

function shareLinkUnavailable(): GoneException {
  return new GoneException({
    code: 'share_link_unavailable',
    message:
      'This share link is no longer active. Ask the owner of the diagram for a new one.',
  });
}

function collaboratorNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'collaborator_not_found',
    message: 'That person does not have access to this diagram',
  });
}

function invitationNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'invitation_not_found',
    message: 'Invitation not found',
  });
}

function toCollaboratorDto(collaborator: Collaborator): CollaboratorDto {
  return {
    userId: collaborator.userId,
    name: collaborator.user?.name ?? 'Unknown user',
    avatarUrl: collaborator.user?.avatarUrl ?? null,
    email: collaborator.email,
    role: collaborator.role,
    addedAt: collaborator.createdAt.toISOString(),
  };
}

function toInvitationDto(invitation: DiagramInvitation): InvitationDto {
  return {
    id: invitation.id,
    email: invitation.email,
    role: invitation.role,
    createdAt: invitation.createdAt.toISOString(),
  };
}

/**
 * Sharing a diagram: collaborators invited by email, and links.
 *
 * Managing who has access is the owner's business alone. What a grant then
 * allows is decided in one place, DiagramAccessService.
 */
@Injectable()
export class SharingService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly access: DiagramAccessService,
    private readonly config: AppConfig,
    private readonly live: LiveDocuments,
    private readonly email: EmailService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Tells the person by email that a diagram was shared with them. Only for
   * a new invitation or a changed role, and within limits, so that Freagram
   * cannot be used to flood an inbox: one email per diagram and address a
   * day, ten a day to any one address, fifty a day from any one person. Past
   * a limit the invitation still works; only the email is skipped.
   */
  private async mailInvitation(
    principal: Principal,
    diagram: { id: string; title: string },
    to: string,
    role: ShareRole,
    hasAccount: boolean,
  ): Promise<void> {
    if (!(await this.mayMailInvitation(principal.userId, diagram.id, to))) {
      return;
    }
    const inviter = await this.dataSource
      .getRepository(User)
      .findOne({ where: { id: principal.userId } });
    void this.email.send(
      to,
      invitationEmail({
        inviter: inviter?.name ?? 'Someone',
        title: diagram.title,
        canEdit: role === 'editor',
        url: `${this.config.appUrl}/d/${diagram.id}`,
        hasAccount,
      }),
    );
  }

  private async mayMailInvitation(
    userId: string,
    diagramId: string,
    to: string,
  ): Promise<boolean> {
    try {
      const redis = await this.redis.client();
      const first = await redis.set(
        `invite:mailed:${diagramId}:${to}`,
        '1',
        'EX',
        INVITE_MAIL_WINDOW_SECONDS,
        'NX',
      );
      if (first !== 'OK') return false;
      const counts = await Promise.all(
        [`invite:mails:${to}`, `invite:sent:${userId}`].map(async (key) => {
          const count = await redis.incr(key);
          if (count === 1) await redis.expire(key, INVITE_MAIL_WINDOW_SECONDS);
          return count;
        }),
      );
      return (
        counts[0] <= INVITE_MAILS_PER_ADDRESS &&
        counts[1] <= INVITE_MAILS_PER_SENDER
      );
    } catch {
      // Without Redis there is no way to count: better no email than a flood.
      return false;
    }
  }

  private get collaborators() {
    return this.dataSource.getRepository(Collaborator);
  }
  private get invitations() {
    return this.dataSource.getRepository(DiagramInvitation);
  }
  private get links() {
    return this.dataSource.getRepository(ShareLink);
  }
  private get members() {
    return this.dataSource.getRepository(ShareLinkMember);
  }

  private async owned(principal: Principal, diagramId: string) {
    return (await this.access.require(principal, diagramId, 'owner')).diagram;
  }

  // --- Overview ----------------------------------------------------------------------
  /** Everyone and everything that gives access to the diagram. */
  async overview(
    principal: Principal,
    diagramId: string,
  ): Promise<DiagramSharingDto> {
    const diagram = await this.owned(principal, diagramId);
    const [owner, collaborators, invitations, links] = await Promise.all([
      this.dataSource
        .getRepository(User)
        .findOneOrFail({ where: { id: diagram.ownerId } }),
      this.collaborators.find({
        where: { diagramId },
        relations: { user: true },
        order: { createdAt: 'ASC' },
      }),
      this.invitations.find({
        where: { diagramId },
        order: { createdAt: 'ASC' },
      }),
      this.linksOf(diagramId),
    ]);
    return {
      owner: {
        userId: owner.id,
        name: owner.name,
        email: owner.email,
        avatarUrl: owner.avatarUrl,
      },
      collaborators: collaborators.map(toCollaboratorDto),
      invitations: invitations.map(toInvitationDto),
      links,
    };
  }

  // --- People ------------------------------------------------------------------------
  /**
   * Gives the person with this email address access. If nobody has signed in
   * with the address yet, the invitation waits until someone does.
   */
  async invite(
    principal: Principal,
    diagramId: string,
    body: { email: string; role: ShareRole },
  ): Promise<InviteResultDto> {
    const diagram = await this.owned(principal, diagramId);
    const email = normalizeEmail(body.email);
    const user = await this.findUserByEmail(email);

    if (user?.id === diagram.ownerId) {
      throw new BadRequestException({
        code: 'cannot_invite_owner',
        message:
          'That is the owner of this diagram, who already has full access',
      });
    }

    // Already a collaborator (the owner can see who they are): a new role.
    const collaborator = user
      ? await this.collaborators.findOne({
          where: { diagramId, userId: user.id },
        })
      : null;
    if (user && collaborator) {
      if (collaborator.role !== body.role) {
        await this.collaborators.update(
          { diagramId, userId: user.id },
          { role: body.role },
        );
        this.live.accessChanged(diagramId);
        await this.mailInvitation(
          principal,
          diagram,
          user.email,
          body.role,
          true,
        );
      }
      return {
        kind: 'collaborator',
        collaborator: await this.collaboratorDto(diagramId, user.id),
      };
    }

    // Everyone else gets an invitation, whether or not the address has an
    // account, so that inviting says nothing about who uses Freagram. A
    // verified account has access at once (see grantsSql) and becomes a
    // collaborator when it first opens the diagram.
    const before = await this.invitations.findOne({
      where: { diagramId, email },
    });
    await this.invitations.upsert(
      {
        diagramId,
        email,
        role: body.role,
        invitedByUserId: principal.userId,
      },
      { conflictPaths: ['diagramId', 'email'] },
    );
    const invitation = await this.invitations.findOneOrFail({
      where: { diagramId, email },
    });
    if (user) this.live.accessChanged(diagramId);
    if (before?.role !== body.role) {
      await this.mailInvitation(principal, diagram, email, body.role, !!user);
    }
    return { kind: 'invitation', invitation: toInvitationDto(invitation) };
  }

  async setCollaboratorRole(
    principal: Principal,
    diagramId: string,
    userId: string,
    role: ShareRole,
  ): Promise<CollaboratorDto> {
    await this.owned(principal, diagramId);
    const result = await this.collaborators.update(
      { diagramId, userId },
      { role },
    );
    if (!result.affected) throw collaboratorNotFound();
    this.live.accessChanged(diagramId);
    return this.collaboratorDto(diagramId, userId);
  }

  /**
   * Takes away everything that gives `userId` access: their invitation and
   * their membership of any of the diagram's links. The owner can remove
   * anyone; everybody else can only remove themselves ("leave").
   */
  async removeCollaborator(
    principal: Principal,
    diagramId: string,
    userId: string,
  ): Promise<void> {
    if (userId === principal.userId) {
      const { role } = await this.access.require(
        principal,
        diagramId,
        'viewer',
      );
      if (role === 'owner') {
        throw new BadRequestException({
          code: 'owner_cannot_leave',
          message:
            'You own this diagram. Move it to the trash if you no longer want it.',
        });
      }
    } else {
      await this.owned(principal, diagramId);
    }

    const removed = await this.dataSource.transaction(async (manager) => {
      const direct = await manager
        .getRepository(Collaborator)
        .delete({ diagramId, userId });
      const viaLinks: [unknown[], number] = await manager.query(
        `DELETE FROM share_link_members m
          USING share_links l
          WHERE l.id = m.share_link_id
            AND l.diagram_id = $1
            AND m.user_id = $2`,
        [diagramId, userId],
      );
      return (direct.affected ?? 0) + (viaLinks[1] ?? 0);
    });
    if (removed === 0) throw collaboratorNotFound();
    this.live.accessChanged(diagramId);
  }

  async setInvitationRole(
    principal: Principal,
    diagramId: string,
    invitationId: string,
    role: ShareRole,
  ): Promise<InvitationDto> {
    await this.owned(principal, diagramId);
    const result = await this.invitations.update(
      { id: invitationId, diagramId },
      { role },
    );
    if (!result.affected) throw invitationNotFound();
    return toInvitationDto(
      await this.invitations.findOneOrFail({ where: { id: invitationId } }),
    );
  }

  async cancelInvitation(
    principal: Principal,
    diagramId: string,
    invitationId: string,
  ): Promise<void> {
    await this.owned(principal, diagramId);
    const result = await this.invitations.delete({
      id: invitationId,
      diagramId,
    });
    if (!result.affected) throw invitationNotFound();
  }

  // --- Links -------------------------------------------------------------------------
  async listLinks(
    principal: Principal,
    diagramId: string,
  ): Promise<ShareLinkDto[]> {
    await this.owned(principal, diagramId);
    return this.linksOf(diagramId);
  }

  async createLink(
    principal: Principal,
    diagramId: string,
    body: { role: ShareRole; expiresAt?: string | null },
  ): Promise<ShareLinkDto> {
    await this.owned(principal, diagramId);
    const expiresAt = this.parseExpiry(body.expiresAt);
    const link = await this.links.save(
      this.links.create({
        diagramId,
        token: randomToken(32),
        role: body.role,
        createdByUserId: principal.userId,
        expiresAt,
        revokedAt: null,
      }),
    );
    return this.toLinkDto(link, []);
  }

  /** Stops the link working, immediately and for everyone who joined by it. */
  async revokeLink(
    principal: Principal,
    diagramId: string,
    linkId: string,
  ): Promise<void> {
    await this.owned(principal, diagramId);
    const result = await this.links.update(
      { id: linkId, diagramId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    if (!result.affected) throw shareLinkNotFound();
    // Everyone who came in by this link is out, now.
    this.live.accessChanged(diagramId);
  }

  // --- Opening a link ----------------------------------------------------------------
  /**
   * What a link shows. No account is needed: holding the link is the
   * permission. A signed-in caller also learns the access they already have.
   */
  async open(
    token: string,
    principal: Principal | undefined,
  ): Promise<SharedDiagramDto> {
    const { link, diagram } = await this.activeLink(token, { current: true });
    return {
      id: diagram.id,
      title: diagram.title,
      code: diagram.code,
      kind: diagram.kind,
      theme: diagram.theme,
      layout: diagram.layout,
      version: diagram.version,
      updatedAt: diagram.updatedAt.toISOString(),
      role: link.role,
      expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
      access: principal ? await this.access.roleOf(principal, diagram) : null,
    };
  }

  /**
   * The diagram behind an active link, as stored (for its picture: what
   * is being typed live reaches it with the next save).
   */
  async linkedDiagram(token: string): Promise<Diagram> {
    return (await this.activeLink(token)).diagram;
  }

  /**
   * Adds the diagram behind a link to the caller's account ("Shared with
   * me"), with the link's role, for as long as the link stays active.
   */
  async join(token: string, principal: Principal): Promise<JoinedDiagramDto> {
    const { link, diagram } = await this.activeLink(token);
    if (diagram.ownerId !== principal.userId) {
      await this.members
        .createQueryBuilder()
        .insert()
        .values({ shareLinkId: link.id, userId: principal.userId })
        .orIgnore()
        .execute();
      // Joining can raise the role of someone who is already connected.
      this.live.accessChanged(diagram.id);
    }
    const role = await this.access.roleOf(principal, diagram);
    return { diagramId: diagram.id, role: role ?? link.role };
  }

  /**
   * Deletes links that have been dead (revoked or expired) for a while.
   * Called by the housekeeping job.
   */
  async purgeDeadLinks(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - DEAD_LINK_RETENTION_DAYS * DAY_MS);
    const result = await this.links
      .createQueryBuilder()
      .delete()
      .from(ShareLink)
      .where('revoked_at < :cutoff OR expires_at < :cutoff', { cutoff })
      .execute();
    return result.affected ?? 0;
  }

  // --- Helpers -----------------------------------------------------------------------
  private async activeLink(
    token: string,
    options: { current?: boolean } = {},
  ): Promise<{ link: ShareLink; diagram: Diagram }> {
    if (!TOKEN_PATTERN.test(token)) throw shareLinkNotFound();
    const find = () =>
      this.links.findOne({
        where: { token },
        relations: { diagram: true },
        // A trashed diagram must be told apart from a missing link.
        withDeleted: true,
      });
    let link = await find();
    if (link && options.current) {
      // The diagram is about to be shown: include what people editing it
      // live typed a moment ago.
      await this.live.flush(link.diagramId);
      link = await find();
    }
    if (!link) throw shareLinkNotFound();
    const expired = link.expiresAt !== null && link.expiresAt <= new Date();
    if (link.revokedAt || expired || !link.diagram || link.diagram.deletedAt) {
      throw shareLinkUnavailable();
    }
    return { link, diagram: link.diagram };
  }

  /** The diagram's links that have not been revoked, oldest first. */
  private async linksOf(diagramId: string): Promise<ShareLinkDto[]> {
    const links = await this.links.find({
      where: { diagramId, revokedAt: IsNull() },
      order: { createdAt: 'ASC' },
    });
    if (links.length === 0) return [];
    const members = await this.members.find({
      where: { shareLinkId: In(links.map((link) => link.id)) },
      relations: { user: true },
      order: { joinedAt: 'ASC' },
    });
    return links.map((link) =>
      this.toLinkDto(
        link,
        members
          .filter((member) => member.shareLinkId === link.id)
          .map(
            (member): ShareLinkMemberDto => ({
              userId: member.userId,
              name: member.user?.name ?? 'Unknown user',
              avatarUrl: member.user?.avatarUrl ?? null,
              joinedAt: member.joinedAt.toISOString(),
            }),
          ),
      ),
    );
  }

  private toLinkDto(
    link: ShareLink,
    members: ShareLinkMemberDto[],
  ): ShareLinkDto {
    return {
      id: link.id,
      token: link.token,
      url: `${this.config.appUrl}/s/${link.token}`,
      role: link.role,
      expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
      expired: link.expiresAt !== null && link.expiresAt <= new Date(),
      createdAt: link.createdAt.toISOString(),
      members,
    };
  }

  private parseExpiry(value: string | null | undefined): Date | null {
    if (value === null || value === undefined) return null;
    const expiresAt = new Date(value);
    const now = Date.now();
    const latest = now + MAX_SHARE_LINK_LIFETIME_DAYS * DAY_MS;
    if (
      Number.isNaN(expiresAt.getTime()) ||
      expiresAt.getTime() <= now ||
      expiresAt.getTime() > latest
    ) {
      throw new BadRequestException({
        code: 'invalid_expiry',
        message: `expiresAt must be in the future and at most ${MAX_SHARE_LINK_LIFETIME_DAYS} days away`,
      });
    }
    return expiresAt;
  }

  private async collaboratorDto(
    diagramId: string,
    userId: string,
  ): Promise<CollaboratorDto> {
    const collaborator = await this.collaborators.findOne({
      where: { diagramId, userId },
      relations: { user: true },
    });
    if (!collaborator) throw collaboratorNotFound();
    return toCollaboratorDto(collaborator);
  }

  /**
   * The account an address belongs to: the one that signed up with it, or
   * else the single account that has a sign-in provider with that address.
   * Only addresses a provider has verified count: anybody can sign up with a
   * password under somebody else's address, and must not receive what is
   * shared with it (it stays an invitation instead).
   */
  private async findUserByEmail(email: string): Promise<User | null> {
    const users = this.dataSource.getRepository(User);
    const primary = await users.findOne({
      where: { email, emailVerified: true },
    });
    if (primary) return primary;
    const linked: Array<{ user_id: string }> = await this.dataSource.query(
      `SELECT DISTINCT user_id FROM oauth_accounts WHERE email = $1 LIMIT 2`,
      [email],
    );
    // Ambiguous: leave it as an invitation for whoever signs in with it.
    if (linked.length !== 1) return null;
    return users.findOne({ where: { id: linked[0].user_id } });
  }
}
