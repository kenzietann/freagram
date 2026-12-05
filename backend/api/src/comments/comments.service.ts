import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  type CommentAnchorDto,
  type CommentDto,
  type CommentPersonDto,
  type CommentThreadDto,
  type CreateCommentThreadDto,
  MAX_COMMENT_MENTIONS,
  MAX_COMMENT_REPLIES,
  MAX_COMMENT_THREADS,
  type ReplyToCommentDto,
  type SharingPersonDto,
} from '@freagram/shared';
import { DataSource, IsNull } from 'typeorm';
import type { Principal } from '../auth/principal';
import { AppConfig } from '../config/app-config';
import { DiagramComment, User } from '../database/entities';
import { DiagramAccessService } from '../diagrams/diagram-access.service';
import { mentionEmail } from '../email/email-templates';
import { EmailService } from '../email/email.service';
import { LiveDocuments } from '../live/live-documents';
import { RedisService } from '../redis/redis.service';

/** One mention email per diagram and person in this long… */
const MENTION_MAIL_GAP_SECONDS = 10 * 60;
/** …and no more than this many a day from any one person. */
export const MENTION_MAILS_PER_SENDER = 50;
const DAY_SECONDS = 24 * 60 * 60;

function commentNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'comment_not_found',
    message: 'Comment not found',
  });
}

function person(user: User | null | undefined): SharingPersonDto | null {
  return user
    ? { userId: user.id, name: user.name, avatarUrl: user.avatarUrl ?? null }
    : null;
}

function toCommentDto(comment: DiagramComment): CommentDto {
  return {
    id: comment.id,
    author: person(comment.author),
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
    editedAt: comment.editedAt?.toISOString() ?? null,
  };
}

function anchorOf(comment: DiagramComment): CommentAnchorDto | null {
  return comment.anchorType && comment.anchorId !== null
    ? {
        type: comment.anchorType,
        id: comment.anchorId,
        label: comment.anchorLabel ?? '',
      }
    : null;
}

/**
 * Comments on diagrams. Who may do what is decided by the diagram's access
 * check, like everything else about a diagram:
 *
 *  - anyone who can open the diagram reads its comments;
 *  - commenters, editors and the owner write them, reply and resolve;
 *  - a comment is changed by its author alone, and removed by its author or
 *    the diagram's owner. Removing the first comment of a thread removes
 *    the thread.
 *
 * A comment that is not on the diagram named in the request is "not found",
 * as if it did not exist.
 */
@Injectable()
export class CommentsService {
  private readonly logger = new Logger(CommentsService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly access: DiagramAccessService,
    private readonly live: LiveDocuments,
    private readonly config: AppConfig,
    private readonly email: EmailService,
    private readonly redis: RedisService,
  ) {}

  private get comments() {
    return this.dataSource.getRepository(DiagramComment);
  }

  /** Every thread on the diagram, oldest first. */
  async list(
    principal: Principal,
    diagramId: string,
  ): Promise<CommentThreadDto[]> {
    await this.access.require(principal, diagramId, 'viewer');
    return this.threads(diagramId);
  }

  async thread(
    principal: Principal,
    diagramId: string,
    threadId: string,
  ): Promise<CommentThreadDto> {
    await this.access.require(principal, diagramId, 'viewer');
    return this.threadDto(diagramId, threadId);
  }

  async create(
    principal: Principal,
    diagramId: string,
    body: CreateCommentThreadDto,
  ): Promise<CommentThreadDto> {
    const { diagram } = await this.access.require(
      principal,
      diagramId,
      'commenter',
    );
    const count = await this.comments.count({
      where: { diagramId, threadId: IsNull() },
    });
    if (count >= MAX_COMMENT_THREADS) {
      throw new BadRequestException({
        code: 'too_many_comments',
        message: `A diagram can have at most ${MAX_COMMENT_THREADS} comment threads. Remove some resolved ones first.`,
      });
    }
    const anchor = body.anchor ?? null;
    const saved = await this.comments.save(
      this.comments.create({
        diagramId,
        threadId: null,
        authorUserId: principal.userId,
        body: body.body,
        anchorType: anchor?.type ?? null,
        anchorId: anchor?.id ?? null,
        anchorLabel: anchor ? anchor.label : null,
        resolvedAt: null,
        resolvedByUserId: null,
        editedAt: null,
      }),
    );
    this.live.commentsChanged(diagramId);
    void this.mailMentions(principal, diagram, saved.id, body.mentions);
    return this.threadDto(diagramId, saved.id);
  }

  async reply(
    principal: Principal,
    diagramId: string,
    threadId: string,
    body: ReplyToCommentDto,
  ): Promise<CommentThreadDto> {
    const { diagram } = await this.access.require(
      principal,
      diagramId,
      'commenter',
    );
    await this.root(diagramId, threadId);
    const replies = await this.comments.count({ where: { threadId } });
    if (replies >= MAX_COMMENT_REPLIES) {
      throw new BadRequestException({
        code: 'too_many_replies',
        message: `A thread can have at most ${MAX_COMMENT_REPLIES} replies. Start a new one.`,
      });
    }
    await this.comments.save(
      this.comments.create({
        diagramId,
        threadId,
        authorUserId: principal.userId,
        body: body.body,
        anchorType: null,
        anchorId: null,
        anchorLabel: null,
        resolvedAt: null,
        resolvedByUserId: null,
        editedAt: null,
      }),
    );
    // A reply opens a resolved thread again: something is still to be said.
    await this.comments.update(
      { id: threadId },
      { resolvedAt: null, resolvedByUserId: null },
    );
    this.live.commentsChanged(diagramId);
    void this.mailMentions(principal, diagram, threadId, body.mentions);
    return this.threadDto(diagramId, threadId);
  }

  async edit(
    principal: Principal,
    diagramId: string,
    commentId: string,
    text: string,
  ): Promise<CommentThreadDto> {
    await this.access.require(principal, diagramId, 'commenter');
    const comment = await this.comments.findOne({
      where: { id: commentId, diagramId },
    });
    if (!comment) throw commentNotFound();
    if (comment.authorUserId !== principal.userId) {
      throw new ForbiddenException({
        code: 'not_your_comment',
        message: 'Only its author can change a comment',
      });
    }
    if (comment.body !== text) {
      await this.comments.update(
        { id: commentId },
        { body: text, editedAt: new Date() },
      );
      this.live.commentsChanged(diagramId);
    }
    return this.threadDto(diagramId, comment.threadId ?? comment.id);
  }

  /**
   * Removes a comment — and its replies, if it starts a thread. Its author
   * may, as long as they can still comment; the owner always may.
   */
  async remove(
    principal: Principal,
    diagramId: string,
    commentId: string,
  ): Promise<void> {
    const { role } = await this.access.require(principal, diagramId, 'viewer');
    const comment = await this.comments.findOne({
      where: { id: commentId, diagramId },
    });
    if (!comment) throw commentNotFound();
    const mine =
      comment.authorUserId === principal.userId &&
      (role === 'owner' || role === 'editor' || role === 'commenter');
    if (!mine && role !== 'owner') {
      throw new ForbiddenException({
        code: 'not_your_comment',
        message:
          'Only its author or the owner of the diagram can remove a comment',
      });
    }
    await this.comments.delete({ id: commentId });
    this.live.commentsChanged(diagramId);
  }

  async resolve(
    principal: Principal,
    diagramId: string,
    threadId: string,
    resolved: boolean,
  ): Promise<CommentThreadDto> {
    await this.access.require(principal, diagramId, 'commenter');
    const root = await this.root(diagramId, threadId);
    if ((root.resolvedAt !== null) !== resolved) {
      await this.comments.update(
        { id: threadId },
        resolved
          ? { resolvedAt: new Date(), resolvedByUserId: principal.userId }
          : { resolvedAt: null, resolvedByUserId: null },
      );
      this.live.commentsChanged(diagramId);
    }
    return this.threadDto(diagramId, threadId);
  }

  /**
   * Whom a comment can mention: everybody with an account who can open the
   * diagram, but the caller. Names and pictures only — the same as those
   * people see of each other while the diagram is open.
   */
  async people(
    principal: Principal,
    diagramId: string,
  ): Promise<CommentPersonDto[]> {
    await this.access.require(principal, diagramId, 'commenter');
    const people = await this.mentionable(diagramId);
    return people.filter((one) => one.userId !== principal.userId);
  }

  // --- Reading ------------------------------------------------------------------------
  private async root(
    diagramId: string,
    threadId: string,
  ): Promise<DiagramComment> {
    const root = await this.comments.findOne({
      where: { id: threadId, diagramId, threadId: IsNull() },
    });
    if (!root) throw commentNotFound();
    return root;
  }

  private async threads(
    diagramId: string,
    only?: string,
  ): Promise<CommentThreadDto[]> {
    const query = this.comments
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.author', 'author')
      .leftJoinAndSelect('c.resolvedBy', 'resolvedBy')
      .where('c.diagramId = :diagramId', { diagramId })
      .orderBy('c.createdAt', 'ASC')
      .addOrderBy('c.id', 'ASC');
    if (only) {
      query.andWhere('(c.id = :only OR c.threadId = :only)', { only });
    }
    const rows = await query.getMany();
    const threads = new Map<string, CommentThreadDto>();
    for (const row of rows) {
      if (row.threadId === null) {
        threads.set(row.id, {
          id: row.id,
          anchor: anchorOf(row),
          resolvedAt: row.resolvedAt?.toISOString() ?? null,
          resolvedBy: row.resolvedAt ? person(row.resolvedBy) : null,
          comments: [toCommentDto(row)],
        });
      }
    }
    for (const row of rows) {
      if (row.threadId !== null) {
        threads.get(row.threadId)?.comments.push(toCommentDto(row));
      }
    }
    return [...threads.values()];
  }

  private async threadDto(
    diagramId: string,
    threadId: string,
  ): Promise<CommentThreadDto> {
    const [thread] = await this.threads(diagramId, threadId);
    if (!thread) throw commentNotFound();
    return thread;
  }

  private async mentionable(diagramId: string): Promise<CommentPersonDto[]> {
    const rows: Array<{ id: string; name: string; avatar_url: string | null }> =
      await this.dataSource.query(
        `SELECT u.id, u.name, u.avatar_url FROM users u
          WHERE u.id IN (
                  SELECT d.owner_id FROM diagrams d WHERE d.id = $1
                  UNION
                  SELECT c.user_id FROM collaborators c WHERE c.diagram_id = $1
                  UNION
                  -- Invited by address, before their first visit.
                  SELECT u2.id FROM diagram_invitations i
                    JOIN users u2 ON u2.email = i.email AND u2.email_verified
                   WHERE i.diagram_id = $1
                  UNION
                  SELECT o.user_id FROM diagram_invitations i
                    JOIN oauth_accounts o ON lower(o.email) = i.email
                   WHERE i.diagram_id = $1
                  UNION
                  SELECT m.user_id FROM share_link_members m
                    JOIN share_links l ON l.id = m.share_link_id
                   WHERE l.diagram_id = $1
                     AND l.revoked_at IS NULL
                     AND (l.expires_at IS NULL OR l.expires_at > now())
                )
          ORDER BY lower(u.name), u.id`,
        [diagramId],
      );
    return rows.map((row) => ({
      userId: row.id,
      name: row.name,
      avatarUrl: row.avatar_url,
    }));
  }

  // --- Mentions -----------------------------------------------------------------------
  /**
   * Emails the people a comment mentions — only people who can open the
   * diagram, and within limits, so that comments cannot be used to flood an
   * inbox: one email per diagram and person every ten minutes, fifty a day
   * from any one person. The email says who and where, never what: the
   * comment's words stay in Freagram.
   */
  private async mailMentions(
    principal: Principal,
    diagram: { id: string; title: string },
    threadId: string,
    mentions: readonly string[] | undefined,
  ): Promise<void> {
    try {
      const wanted = new Set(
        (mentions ?? [])
          .filter((id) => id !== principal.userId)
          .slice(0, MAX_COMMENT_MENTIONS),
      );
      if (wanted.size === 0) return;
      const allowed = (await this.mentionable(diagram.id)).filter((one) =>
        wanted.has(one.userId),
      );
      if (allowed.length === 0) return;
      const users = this.dataSource.getRepository(User);
      const author = await users.findOne({ where: { id: principal.userId } });
      for (const one of allowed) {
        const user = await users.findOne({ where: { id: one.userId } });
        if (!user?.email || !user.emailVerified) continue;
        if (!(await this.mayMail(principal.userId, diagram.id, user.id))) {
          continue;
        }
        void this.email.send(
          user.email,
          mentionEmail({
            author: author?.name ?? 'Someone',
            title: diagram.title,
            url: `${this.config.appUrl}/d/${diagram.id}?comment=${threadId}`,
          }),
        );
      }
    } catch (error) {
      // The comment is saved; only the email is lost.
      this.logger.warn(
        `Could not send mention emails: ${error instanceof Error ? error.name : 'unknown error'}`,
      );
    }
  }

  private async mayMail(
    from: string,
    diagramId: string,
    to: string,
  ): Promise<boolean> {
    try {
      const redis = await this.redis.client();
      const first = await redis.set(
        `mention:mailed:${diagramId}:${to}`,
        '1',
        'EX',
        MENTION_MAIL_GAP_SECONDS,
        'NX',
      );
      if (first !== 'OK') return false;
      const key = `mention:sent:${from}`;
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, DAY_SECONDS);
      return count <= MENTION_MAILS_PER_SENDER;
    } catch {
      // Without Redis there is no way to count: better no email than a flood.
      return false;
    }
  }
}
