import { Diagram } from './diagram.entity';
import { Folder } from './folder.entity';
import { OAuthAccount } from './oauth-account.entity';
import { RefreshToken } from './refresh-token.entity';
import { User } from './user.entity';

export * from './diagram.entity';
export * from './folder.entity';
export * from './oauth-account.entity';
export * from './refresh-token.entity';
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
] as const;
