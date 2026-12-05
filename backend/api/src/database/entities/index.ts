import { ApiKey } from './api-key.entity';
import { Collaborator } from './collaborator.entity';
import { DiagramComment } from './diagram-comment.entity';
import { DiagramCollabState } from './diagram-collab-state.entity';
import { DiagramInvitation } from './diagram-invitation.entity';
import { DiagramVersion } from './diagram-version.entity';
import { Diagram } from './diagram.entity';
import { EmailToken } from './email-token.entity';
import { Folder } from './folder.entity';
import { OAuthAccount } from './oauth-account.entity';
import { OAuthClient, OAuthCode, OAuthGrant, OAuthToken } from './oauth.entity';
import { RefreshToken } from './refresh-token.entity';
import { ShareLinkMember } from './share-link-member.entity';
import { ShareLink } from './share-link.entity';
import { User } from './user.entity';

export * from './api-key.entity';
export * from './collaborator.entity';
export * from './diagram-comment.entity';
export * from './diagram-collab-state.entity';
export * from './diagram-invitation.entity';
export * from './diagram-version.entity';
export * from './diagram.entity';
export * from './email-token.entity';
export * from './folder.entity';
export * from './oauth-account.entity';
export * from './oauth.entity';
export * from './refresh-token.entity';
export * from './share-link-member.entity';
export * from './share-link.entity';
export * from './user.entity';

/**
 * Explicit entity list (no globbing) so the webpack bundle, the TypeORM CLI
 * and the tests all see exactly the same schema.
 */
export const ENTITIES = [
  User,
  OAuthAccount,
  RefreshToken,
  Folder,
  Diagram,
  DiagramVersion,
  Collaborator,
  DiagramInvitation,
  ShareLink,
  ShareLinkMember,
  ApiKey,
  DiagramCollabState,
  EmailToken,
  OAuthClient,
  OAuthGrant,
  OAuthToken,
  OAuthCode,
  DiagramComment,
] as const;
