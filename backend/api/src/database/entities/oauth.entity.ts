import type { ApiScope } from '@freagram/shared';
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from './user.entity';

export type OAuthClientRegistration = 'dynamic' | 'metadata_document';
export type OAuthTokenEndpointAuthMethod =
  | 'none'
  | 'client_secret_post'
  | 'client_secret_basic';
export type OAuthTokenKind = 'access' | 'refresh';

const SCOPES_CHECK = `cardinality("scopes") > 0 AND "scopes" <@ ARRAY['diagrams:read', 'diagrams:write', 'diagrams:share']::text[]`;

/**
 * An app that connects to the MCP server by OAuth: registered on the spot
 * (RFC 7591), or known by the address of a document it publishes about
 * itself (a client ID metadata document), kept here as last fetched.
 */
@Entity('oauth_clients')
@Check(
  'ck_oauth_clients_registration',
  `"registration" IN ('dynamic', 'metadata_document')`,
)
@Check(
  'ck_oauth_clients_auth_method',
  `"token_endpoint_auth_method" IN ('none', 'client_secret_post', 'client_secret_basic')`,
)
export class OAuthClient {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** The `client_id` the app presents: random, or its document's URL. */
  @Index('uq_oauth_clients_client_id', { unique: true })
  @Column({ type: 'varchar', length: 2048 })
  clientId!: string;

  @Column({ type: 'varchar', length: 20 })
  registration!: OAuthClientRegistration;

  /** SHA-256 (hex) of the secret, for confidential clients. Never logged. */
  @Column({ type: 'char', length: 64, nullable: true })
  clientSecretHash!: string | null;

  @Column({ type: 'varchar', length: 32 })
  tokenEndpointAuthMethod!: OAuthTokenEndpointAuthMethod;

  @Column({ type: 'varchar', length: 100 })
  clientName!: string;

  @Column({ type: 'varchar', length: 2048, nullable: true })
  clientUri!: string | null;

  @Column({ type: 'text', array: true })
  redirectUris!: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  /** When a metadata document was last read. Null for dynamic clients. */
  @Column({ type: 'timestamptz', nullable: true })
  metadataFetchedAt!: Date | null;
}

/**
 * One "yes" of one person to one app: what the app may do, until the person
 * disconnects it in settings. Every token belongs to a grant.
 */
@Entity('oauth_grants')
@Check('ck_oauth_grants_scopes', SCOPES_CHECK)
export class OAuthGrant {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_oauth_grants_user',
  })
  user?: User;

  @Index('ix_oauth_grants_user')
  @Column({ type: 'uuid' })
  userId!: string;

  @ManyToOne(() => OAuthClient, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'oauth_client_id',
    foreignKeyConstraintName: 'fk_oauth_grants_client',
  })
  oauthClient?: OAuthClient;

  @Index('ix_oauth_grants_client')
  @Column({ type: 'uuid' })
  oauthClientId!: string;

  @Column({ type: 'text', array: true })
  scopes!: ApiScope[];

  /** The resource (RFC 8707) the grant's tokens are for: the MCP server. */
  @Column({ type: 'varchar', length: 2048 })
  resource!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  lastUsedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;
}

/**
 * An access or refresh token. Only its SHA-256 is stored. Refresh tokens
 * rotate: using one marks it `rotatedAt` and issues its successor.
 */
@Entity('oauth_tokens')
@Check('ck_oauth_tokens_kind', `"kind" IN ('access', 'refresh')`)
export class OAuthToken {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => OAuthGrant, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'grant_id',
    foreignKeyConstraintName: 'fk_oauth_tokens_grant',
  })
  grant?: OAuthGrant;

  @Index('ix_oauth_tokens_grant')
  @Column({ type: 'uuid' })
  grantId!: string;

  @Column({ type: 'varchar', length: 10 })
  kind!: OAuthTokenKind;

  @Index('uq_oauth_tokens_token_hash', { unique: true })
  @Column({ type: 'char', length: 64 })
  tokenHash!: string;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  rotatedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}

/**
 * An authorization code, between the consent page and the app's token
 * request: single use, short-lived, bound to the app, its return address
 * and its PKCE challenge. Only its SHA-256 is stored.
 */
@Entity('oauth_codes')
@Check('ck_oauth_codes_scopes', SCOPES_CHECK)
export class OAuthCode {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('uq_oauth_codes_code_hash', { unique: true })
  @Column({ type: 'char', length: 64 })
  codeHash!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_oauth_codes_user',
  })
  user?: User;

  @Index('ix_oauth_codes_user')
  @Column({ type: 'uuid' })
  userId!: string;

  @ManyToOne(() => OAuthClient, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'oauth_client_id',
    foreignKeyConstraintName: 'fk_oauth_codes_client',
  })
  oauthClient?: OAuthClient;

  @Index('ix_oauth_codes_client')
  @Column({ type: 'uuid' })
  oauthClientId!: string;

  @Column({ type: 'varchar', length: 2048 })
  redirectUri!: string;

  @Column({ type: 'text', array: true })
  scopes!: ApiScope[];

  /** S256 of the verifier, base64url. */
  @Column({ type: 'varchar', length: 128 })
  codeChallenge!: string;

  @Column({ type: 'varchar', length: 2048 })
  resource!: string;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
