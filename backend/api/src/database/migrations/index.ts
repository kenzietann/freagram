import { CreateUsers1795996800000 } from './1795996800000-CreateUsers';
import { CreateAuthTables1796083200000 } from './1796083200000-CreateAuthTables';
import { CreateFoldersAndDiagrams1796169600000 } from './1796169600000-CreateFoldersAndDiagrams';

/**
 * Ordered list of every migration. Add new migrations to the end.
 * Listed explicitly (no globbing) so they are part of the webpack bundle.
 */
export const MIGRATIONS = [
  CreateUsers1795996800000,
  CreateAuthTables1796083200000,
  CreateFoldersAndDiagrams1796169600000,
] as const;
