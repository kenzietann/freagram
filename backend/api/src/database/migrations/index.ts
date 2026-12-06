import { CreateUsers1795996800000 } from './1795996800000-CreateUsers';
import { CreateAuthTables1796083200000 } from './1796083200000-CreateAuthTables';
import { CreateFoldersAndDiagrams1796169600000 } from './1796169600000-CreateFoldersAndDiagrams';
import { CreateDiagramVersions1796256000000 } from './1796256000000-CreateDiagramVersions';
import { CreateSharing1796342400000 } from './1796342400000-CreateSharing';
import { CreateApiKeys1796428800000 } from './1796428800000-CreateApiKeys';
import { CreateDiagramCollabStates1796515200000 } from './1796515200000-CreateDiagramCollabStates';
import { AddPasswordSignIn1796601600000 } from './1796601600000-AddPasswordSignIn';
import { CreateEmailTokens1796688000000 } from './1796688000000-CreateEmailTokens';
import { AddPrivacyConsent1796774400000 } from './1796774400000-AddPrivacyConsent';
import { AddShareScope1796860800000 } from './1796860800000-AddShareScope';
import { ReadWithWrite1796947200000 } from './1796947200000-ReadWithWrite';
import { CreateOAuth1797033600000 } from './1797033600000-CreateOAuth';
import { CreateComments1797120000000 } from './1797120000000-CreateComments';
import { AllowAttributeComments1797206400000 } from './1797206400000-AllowAttributeComments';

/**
 * Ordered list of every migration. Add new migrations to the end.
 * Listed explicitly (no globbing) so they are part of the webpack bundle.
 */
export const MIGRATIONS = [
  CreateUsers1795996800000,
  CreateAuthTables1796083200000,
  CreateFoldersAndDiagrams1796169600000,
  CreateDiagramVersions1796256000000,
  CreateSharing1796342400000,
  CreateApiKeys1796428800000,
  CreateDiagramCollabStates1796515200000,
  AddPasswordSignIn1796601600000,
  CreateEmailTokens1796688000000,
  AddPrivacyConsent1796774400000,
  AddShareScope1796860800000,
  ReadWithWrite1796947200000,
  CreateOAuth1797033600000,
  CreateComments1797120000000,
  AllowAttributeComments1797206400000,
] as const;
