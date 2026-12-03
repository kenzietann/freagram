import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';
import { Injectable } from '@nestjs/common';
import {
  MAX_OAUTH_CLIENT_NAME_LENGTH,
  MAX_OAUTH_REDIRECT_URIS,
} from '@freagram/shared';
import { AppConfig } from '../config/app-config';
import { OAuthError } from './oauth-error';
import { redirectUriProblem } from './redirect-uris';

const FETCH_TIMEOUT_MS = 5000;
/** A metadata document is a few hundred bytes; anything far larger is not one. */
const MAX_DOCUMENT_BYTES = 16 * 1024;

/** Addresses no request made on an app's say-so may reach. */
const PRIVATE = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  PRIVATE.addSubnet(network, prefix, 'ipv4');
}
for (const [network, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['100::', 64],
  ['2001:db8::', 32],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  PRIVATE.addSubnet(network, prefix, 'ipv6');
}

export function isPrivateAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return PRIVATE.check(address, 'ipv4');
  if (family === 6) {
    // An IPv4 address written as IPv6 is judged as what it is.
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return PRIVATE.check(mapped[1], 'ipv4');
    return PRIVATE.check(address, 'ipv6');
  }
  return true;
}

/** What Freagram keeps of a client ID metadata document. */
export interface ClientMetadata {
  clientName: string;
  clientUri: string | null;
  redirectUris: string[];
}

function invalid(description: string): OAuthError {
  return new OAuthError('invalid_client', description);
}

/**
 * Whether `clientId` names a client ID metadata document: an https URL with
 * a path (the MCP authorization spec's rule), which is fetched to learn who
 * the app is.
 */
export function isMetadataDocumentUrl(
  clientId: string,
  allowHttp = false,
): boolean {
  let url: URL;
  try {
    url = new URL(clientId);
  } catch {
    return false;
  }
  const schemeOk =
    url.protocol === 'https:' || (allowHttp && url.protocol === 'http:');
  return (
    schemeOk &&
    url.pathname.length > 1 &&
    !url.hash &&
    !url.username &&
    !url.password
  );
}

/**
 * Reads client ID metadata documents: the way an app (claude.ai, ChatGPT…)
 * says who it is by the address of a JSON document it publishes, instead
 * of registering first.
 *
 * The address comes from whoever starts an authorization, so fetching it is
 * done with care: https only, no redirects, a short timeout, a small size
 * limit — and never to a private or loopback address, checked on the
 * address actually connected to (so a DNS answer cannot steer it inside).
 */
@Injectable()
export class ClientMetadataFetcher {
  constructor(private readonly config: AppConfig) {}

  async fetch(clientId: string): Promise<ClientMetadata> {
    const allowPrivate = this.config.oauthServer.allowPrivateMetadataHosts;
    if (!isMetadataDocumentUrl(clientId, allowPrivate)) {
      throw invalid('The client_id is not a client metadata document URL.');
    }
    const text = await this.download(new URL(clientId), allowPrivate);
    let document: unknown;
    try {
      document = JSON.parse(text);
    } catch {
      throw invalid('The client metadata document is not JSON.');
    }
    return this.validate(clientId, document);
  }

  private validate(clientId: string, document: unknown): ClientMetadata {
    if (typeof document !== 'object' || document === null) {
      throw invalid('The client metadata document is not a JSON object.');
    }
    const fields = document as Record<string, unknown>;
    if (fields['client_id'] !== clientId) {
      throw invalid(
        'The client metadata document names a different client_id.',
      );
    }
    const redirectUris = fields['redirect_uris'];
    if (
      !Array.isArray(redirectUris) ||
      redirectUris.length === 0 ||
      redirectUris.length > MAX_OAUTH_REDIRECT_URIS ||
      redirectUris.some((uri) => redirectUriProblem(uri) !== null)
    ) {
      throw invalid(
        'The client metadata document has no usable redirect_uris.',
      );
    }
    const name = fields['client_name'];
    const host = new URL(clientId).host;
    const clientUri = fields['client_uri'];
    return {
      clientName:
        typeof name === 'string' && name.trim()
          ? name.trim().slice(0, MAX_OAUTH_CLIENT_NAME_LENGTH)
          : host,
      clientUri:
        typeof clientUri === 'string' && /^https:\/\//.test(clientUri)
          ? clientUri.slice(0, 2048)
          : null,
      redirectUris: redirectUris as string[],
    };
  }

  private download(url: URL, allowPrivate: boolean): Promise<string> {
    const lookup = (
      hostname: string,
      options: object,
      callback: (
        error: NodeJS.ErrnoException | null,
        address: string | LookupAddress[],
        family?: number,
      ) => void,
    ) => {
      dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
        if (error) return callback(error, []);
        const list = addresses as LookupAddress[];
        if (
          !allowPrivate &&
          (list.length === 0 ||
            list.some((entry) => isPrivateAddress(entry.address)))
        ) {
          const refused: NodeJS.ErrnoException = new Error('private address');
          refused.code = 'EPRIVATE';
          return callback(refused, []);
        }
        const wantsAll = (options as { all?: boolean }).all === true;
        if (wantsAll) return callback(null, list);
        return callback(null, list[0].address, list[0].family);
      });
    };

    const client = url.protocol === 'https:' ? https : http;
    return new Promise<string>((resolve, reject) => {
      const fail = () =>
        reject(invalid('The client metadata document could not be read.'));
      if (!allowPrivate && isIP(url.hostname.replace(/^\[|\]$/g, ''))) {
        // An address written out needs no lookup: judge it directly.
        if (isPrivateAddress(url.hostname.replace(/^\[|\]$/g, ''))) {
          return fail();
        }
      }
      const request = client.get(
        url,
        {
          lookup: lookup as never,
          timeout: FETCH_TIMEOUT_MS,
          headers: { accept: 'application/json', 'user-agent': 'Freagram' },
        },
        (response) => {
          if (response.statusCode !== 200) {
            response.resume();
            return fail();
          }
          let size = 0;
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > MAX_DOCUMENT_BYTES) {
              request.destroy();
              return fail();
            }
            chunks.push(chunk);
          });
          response.on('end', () =>
            resolve(Buffer.concat(chunks).toString('utf8')),
          );
          response.on('error', fail);
        },
      );
      request.on('timeout', () => request.destroy());
      request.on('error', fail);
    });
  }
}
