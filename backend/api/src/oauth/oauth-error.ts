/**
 * An error of the OAuth protocol itself (RFC 6749 §5.2, RFC 7591 §3.2.2,
 * RFC 8707): answered as `{ error, error_description }`, the shape every
 * OAuth client reads — not as Freagram's own API error body.
 */
export class OAuthError extends Error {
  constructor(
    readonly error: string,
    readonly description: string,
    readonly status = 400,
  ) {
    super(description);
  }

  body(): { error: string; error_description: string } {
    return { error: this.error, error_description: this.description };
  }
}
