/**
 * The shapes of the API's answers, as classes.
 *
 * The API itself works with the plain interfaces from `@freagram/shared`.
 * These classes exist so that the OpenAPI reference can describe them: each
 * one `implements` its interface, so the compiler keeps the two identical,
 * and the Swagger compiler plugin turns the property types and comments
 * below into the schemas shown at `/api/docs`. Nothing here runs.
 */
import type {
  AccessRole,
  CommentAnchorDto,
  CommentAnchorType,
  CommentDto,
  CommentPersonDto,
  CommentThreadDto,
  ApiErrorBody,
  ApiKeyDto,
  ApiScope,
  AuthContextDto,
  CollaboratorDto,
  ConnectedAccountDto,
  CreatedApiKeyDto,
  DiagramDto,
  DiagramError,
  DiagramKind,
  DiagramLayout,
  DiagramSharingDto,
  DiagramSummaryDto,
  DiagramTheme,
  DiagramVersionDto,
  DiagramVersionSummaryDto,
  FolderDto,
  HealthResponse,
  InvitationDto,
  JoinedDiagramDto,
  MeDto,
  OAuthProvider,
  Paginated,
  ShareLinkDto,
  ShareLinkMemberDto,
  ShareRole,
  SharedDiagramDto,
  UserDto,
  VersionConflictBody,
  VersionReason,
  VersionVia,
} from '@freagram/shared';

/** Every error the API returns has this shape. */
export class ErrorModel implements ApiErrorBody {
  /** The HTTP status, repeated. */
  statusCode!: number;
  /**
   * Stable, machine-readable reason. Branch on this, not on the message.
   * @example "diagram_not_found"
   */
  code!: string;
  /** For people. May be reworded at any time. */
  message!: string;
  /** Validation failures: one entry per invalid field. */
  details?: string[];
}

/** 409: the diagram changed since the version the request was based on. */
export class VersionConflictModel implements VersionConflictBody {
  statusCode!: 409;
  code!: 'version_conflict';
  message!: string;
  /** The diagram's version now. Fetch it, re-apply your change, retry. */
  currentVersion!: number;
}

/** Where Mermaid stopped understanding the source. */
export class DiagramErrorModel implements DiagramError {
  /** One-line summary. */
  message!: string;
  /** Mermaid's full report (snippet, expected tokens), when it has one. */
  detail!: string | null;
  /** 1-based line in the source as sent, or null without a position. */
  line!: number | null;
  /** 0-based column within that line. */
  column!: number | null;
}

/** 422: the Mermaid source cannot be drawn. */
export class InvalidDiagramModel {
  statusCode!: 422;
  code!: 'invalid_diagram';
  message!: string;
  diagramError!: DiagramErrorModel;
}

/** A diagram without its source: what lists and search results contain. */
export class DiagramSummaryModel implements DiagramSummaryDto {
  /** @example "0b5a4c8e-2f0b-4d67-9f43-0b8f3c1a2d11" */
  id!: string;
  /** @example "Checkout flow" */
  title!: string;
  /** Diagram family, detected from the code. */
  kind!: DiagramKind;
  theme!: DiagramTheme;
  layout!: DiagramLayout;
  /** The owner's folder; always null for diagrams shared with the caller. */
  folderId!: string | null;
  /** The owner's star; always false for diagrams shared with the caller. */
  isFavorite!: boolean;
  /**
   * Increases every time the Mermaid code changes. Send it back when you
   * change the code.
   * @example 7
   */
  version!: number;
  /** The first lines of the code, for previews. */
  excerpt!: string;
  /** Size of the code in UTF-8 bytes. */
  sizeBytes!: number;
  /** How many groups (`subgraph`) a flowchart is made of; 0 otherwise. */
  parts!: number;
  ownerId!: string;
  /** @example "Ada Lovelace" */
  ownerName!: string;
  /** What the caller may do with this diagram. */
  role!: AccessRole;
  /** ISO 8601. */
  createdAt!: string;
  /** ISO 8601. When the title or the code last changed. */
  updatedAt!: string;
  /** Set while the diagram is in the trash. */
  deletedAt!: string | null;
}

export class DiagramModel extends DiagramSummaryModel implements DiagramDto {
  /**
   * The Mermaid source.
   * @example "flowchart TD\n  A[Start] --> B[Done]\n"
   */
  code!: string;
}

export class PaginatedDiagramsModel implements Paginated<DiagramSummaryDto> {
  items!: DiagramSummaryModel[];
  /** How many diagrams match in total, across all pages. */
  total!: number;
  page!: number;
  pageSize!: number;
}

export class FolderModel implements FolderDto {
  id!: string;
  /** @example "Architecture" */
  name!: string;
  /** Null for a top-level folder. */
  parentId!: string | null;
  /** Diagrams directly inside this folder (not counting the trash). */
  diagramCount!: number;
  createdAt!: string;
}

export class FolderRemovedModel {
  /** Diagrams that were inside the deleted folders and are now in the trash. */
  trashed!: number;
}

export class TrashEmptiedModel {
  /** Diagrams that were permanently deleted. */
  deleted!: number;
}

/** A point in a diagram's history, without the code. */
export class VersionSummaryModel implements DiagramVersionSummaryDto {
  id!: string;
  diagramId!: string;
  /** The diagram's version counter at that point. */
  version!: number;
  title!: string;
  reason!: VersionReason;
  /** How the change arrived. */
  via!: VersionVia;
  /**
   * A person's name, or "<key name> (API)" for changes made with an API key.
   * @example "Release bot (API)"
   */
  authorName!: string;
  authorUserId!: string | null;
  sizeBytes!: number;
  createdAt!: string;
  /** True for the entry that matches what the diagram contains now. */
  isCurrent!: boolean;
}

export class VersionModel
  extends VersionSummaryModel
  implements DiagramVersionDto
{
  /** The Mermaid source as it was. */
  code!: string;
}

export class PaginatedVersionsModel
  implements Paginated<DiagramVersionSummaryDto>
{
  items!: VersionSummaryModel[];
  total!: number;
  page!: number;
  pageSize!: number;
}

export class CollaboratorModel implements CollaboratorDto {
  userId!: string;
  name!: string;
  avatarUrl!: string | null;
  /** The address the invitation was made out to. */
  email!: string;
  role!: ShareRole;
  addedAt!: string;
}

export class InvitationModel implements InvitationDto {
  id!: string;
  email!: string;
  role!: ShareRole;
  createdAt!: string;
}

/**
 * Access was granted at once (`collaborator`), or the invitation waits for
 * the person's first sign-in (`invitation`). Exactly one of the two is set.
 */
export class InviteResultModel {
  kind!: 'collaborator' | 'invitation';
  collaborator?: CollaboratorModel;
  invitation?: InvitationModel;
}

export class CommentPersonModel implements CommentPersonDto {
  userId!: string;
  name!: string;
  avatarUrl!: string | null;
}

/** Where a thread is on the drawing. */
export class CommentAnchorModel implements CommentAnchorDto {
  type!: CommentAnchorType;
  /** The id Mermaid gives the part: a node's id, an edge's `L_a_b_0`… */
  id!: string;
  /** The text the part showed when the thread was started. */
  label!: string;
}

export class CommentModel implements CommentDto {
  id!: string;
  /** Null once the author's account is gone. */
  author!: CommentPersonModel | null;
  body!: string;
  createdAt!: string;
  /** Set when the words were changed after posting. */
  editedAt!: string | null;
}

export class CommentThreadModel implements CommentThreadDto {
  /** The id of its first comment. */
  id!: string;
  /** Null: about the whole diagram. */
  anchor!: CommentAnchorModel | null;
  /** Set while the thread is resolved. */
  resolvedAt!: string | null;
  resolvedBy!: CommentPersonModel | null;
  /** Oldest first. */
  comments!: CommentModel[];
}

export class ShareLinkMemberModel implements ShareLinkMemberDto {
  userId!: string;
  name!: string;
  avatarUrl!: string | null;
  joinedAt!: string;
}

export class ShareLinkModel implements ShareLinkDto {
  id!: string;
  /** The secret part of the link. */
  token!: string;
  /**
   * The complete address to hand out.
   * @example "https://freagram.example.com/s/a7e_yHdlav3A2YWhtkxzODYXVP-P-dxs-kFQY4MjDEs"
   */
  url!: string;
  role!: ShareRole;
  /** Null: the link works until it is revoked. */
  expiresAt!: string | null;
  /** True once `expiresAt` has passed. */
  expired!: boolean;
  createdAt!: string;
  /** Signed-in people who added the diagram to their account via this link. */
  members!: ShareLinkMemberModel[];
}

export class SharingOwnerModel {
  userId!: string;
  name!: string;
  email!: string;
  avatarUrl!: string | null;
}

export class DiagramSharingModel implements DiagramSharingDto {
  owner!: SharingOwnerModel;
  collaborators!: CollaboratorModel[];
  /** Invitations to addresses nobody has signed in with yet. */
  invitations!: InvitationModel[];
  /** Links that have not been revoked. */
  links!: ShareLinkModel[];
}

/** A diagram as seen through a share link. */
export class SharedDiagramModel implements SharedDiagramDto {
  id!: string;
  title!: string;
  code!: string;
  kind!: DiagramKind;
  theme!: DiagramTheme;
  layout!: DiagramLayout;
  version!: number;
  updatedAt!: string;
  /** What the link allows. Editing always requires signing in. */
  role!: ShareRole;
  expiresAt!: string | null;
  /** The caller's own access if they already have the diagram; else null. */
  access!: AccessRole | null;
}

export class JoinedDiagramModel implements JoinedDiagramDto {
  diagramId!: string;
  role!: AccessRole;
}

export class ValidationResultModel {
  /** Whether Mermaid can parse the source. */
  valid!: boolean;
  kind!: DiagramKind;
  /**
   * Mermaid's own name for the diagram type. Present when valid.
   * @example "flowchart-v2"
   */
  diagramType?: string;
  /** Present when not valid: the first error and where it is. */
  error?: DiagramErrorModel;
}

export class UserModel implements UserDto {
  id!: string;
  email!: string;
  name!: string;
  /** Set for people who signed up with a password. */
  username!: string | null;
  /** Whether the person can sign in with a password. */
  hasPassword!: boolean;
  /** Whether the address is confirmed. */
  emailVerified!: boolean;
  avatarUrl!: string | null;
  createdAt!: string;
}

export class ConnectedAccountModel implements ConnectedAccountDto {
  provider!: OAuthProvider;
  email!: string | null;
  connectedAt!: string;
}

/** How the request was authenticated. */
export class AuthContextModel {
  kind!: 'session' | 'apiKey';
  /** API keys only: the name the key was given. */
  keyName?: string;
  /** API keys only: what the key may do. */
  scopes?: ApiScope[];
}

export class MeModel implements Omit<MeDto, 'auth'> {
  user!: UserModel;
  accounts!: ConnectedAccountModel[];
  auth!: AuthContextModel;
}

export class ApiKeyModel implements ApiKeyDto {
  id!: string;
  name!: string;
  prefix!: string;
  scopes!: ApiScope[];
  createdAt!: string;
  lastUsedAt!: string | null;
}

export class CreatedApiKeyModel
  extends ApiKeyModel
  implements CreatedApiKeyDto
{
  /** The key itself. Shown exactly once. */
  key!: string;
}

export class HealthModel implements HealthResponse {
  status!: 'ok' | 'error';
  service!: 'api' | 'renderer';
  uptimeSeconds!: number;
  /** One entry per dependency: `up` or `down`. */
  checks!: Record<string, 'up' | 'down'>;
}

// `AuthContextDto` is a union; the model above is its flattened description.
export type { AuthContextDto };
