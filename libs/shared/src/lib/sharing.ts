import type { AccessRole, DiagramLayout, DiagramTheme } from './diagram';
import type { DiagramKind } from './diagram-type';

/** What a collaborator or a share link may do. (Owners are never "shared".) */
export const SHARE_ROLES = ['viewer', 'commenter', 'editor'] as const;
export type ShareRole = (typeof SHARE_ROLES)[number];

export const SHARE_ROLE_LABELS: Record<ShareRole, string> = {
  viewer: 'Can view',
  commenter: 'Can comment',
  editor: 'Can edit',
};

/** A person who can open the diagram. */
export interface SharingPersonDto {
  userId: string;
  name: string;
  avatarUrl: string | null;
}

/** Someone the owner invited by email and who has an account. */
export interface CollaboratorDto extends SharingPersonDto {
  email: string;
  role: ShareRole;
  addedAt: string;
}

/**
 * An invitation to an email address nobody has signed in with yet. It turns
 * into a collaborator the first time someone signs in with that address.
 */
export interface InvitationDto {
  id: string;
  email: string;
  role: ShareRole;
  createdAt: string;
}

/** Someone who added the diagram to their account through a share link. */
export interface ShareLinkMemberDto extends SharingPersonDto {
  joinedAt: string;
}

export interface ShareLinkDto {
  id: string;
  /** The secret part of the link. Anyone who has it has the link's access. */
  token: string;
  /** The complete address to hand out. */
  url: string;
  role: ShareRole;
  /** Null: the link works until it is revoked. */
  expiresAt: string | null;
  /** True once `expiresAt` has passed: the link no longer opens anything. */
  expired: boolean;
  createdAt: string;
  /** Signed-in people who opened the diagram in their account via this link. */
  members: ShareLinkMemberDto[];
}

/** Everything the owner sees in the share dialog. */
export interface DiagramSharingDto {
  owner: SharingPersonDto & { email: string };
  collaborators: CollaboratorDto[];
  invitations: InvitationDto[];
  links: ShareLinkDto[];
}

export interface InviteCollaboratorDto {
  email: string;
  role: ShareRole;
}

/**
 * The outcome of an invitation: access was granted straight away (the address
 * belongs to an account), or it is waiting for that person to sign in.
 */
export type InviteResultDto =
  | { kind: 'collaborator'; collaborator: CollaboratorDto }
  | { kind: 'invitation'; invitation: InvitationDto };

export interface UpdateShareRoleDto {
  role: ShareRole;
}

export interface CreateShareLinkDto {
  role: ShareRole;
  /** ISO 8601 time in the future; omit or null for a link that never expires. */
  expiresAt?: string | null;
}

/** A diagram as seen through a share link (`GET /api/v1/shared/:token`). */
export interface SharedDiagramDto {
  id: string;
  title: string;
  code: string;
  kind: DiagramKind;
  theme: DiagramTheme;
  layout: DiagramLayout;
  version: number;
  updatedAt: string;
  /** What the link allows. Editing always requires signing in. */
  role: ShareRole;
  expiresAt: string | null;
  /**
   * The caller's own access to the diagram if they are signed in and already
   * have it in their account (as owner, collaborator or through a link);
   * null otherwise.
   */
  access: AccessRole | null;
}

/** Answer to `POST /api/v1/shared/:token/join`. */
export interface JoinedDiagramDto {
  diagramId: string;
  role: AccessRole;
}

/** Longest time a link may be set to live: effectively "pick any date". */
export const MAX_SHARE_LINK_LIFETIME_DAYS = 3650;
export const MAX_EMAIL_LENGTH = 320;

/** Presets offered in the share dialog. `null` means the link never expires. */
export const SHARE_LINK_EXPIRY_PRESETS: ReadonlyArray<{
  label: string;
  hours: number | null;
}> = [
  { label: 'Never', hours: null },
  { label: '1 hour', hours: 1 },
  { label: '1 day', hours: 24 },
  { label: '7 days', hours: 24 * 7 },
  { label: '30 days', hours: 24 * 30 },
];

const RANK: Record<AccessRole, number> = {
  viewer: 1,
  commenter: 2,
  editor: 3,
  owner: 4,
};

/** True if `role` allows everything `needed` allows. */
export function roleAtLeast(role: AccessRole, needed: AccessRole): boolean {
  return RANK[role] >= RANK[needed];
}

/** The stronger of two roles; either may be missing. */
export function strongerRole<T extends AccessRole>(
  a: T | null | undefined,
  b: T | null | undefined,
): T | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return RANK[a] >= RANK[b] ? a : b;
}

/**
 * A pragmatic check that something looks like an email address: enough to
 * catch typos in a form. Whether the address exists is not knowable here.
 */
export function looksLikeEmail(value: string): boolean {
  const email = value.trim();
  return (
    email.length <= MAX_EMAIL_LENGTH &&
    /^[^\s@<>()[\],;:"\\]+@[^\s@<>()[\],;:"\\]+\.[^\s@<>()[\],;:"\\.]{2,}$/.test(
      email,
    ) &&
    !email.includes('..')
  );
}
