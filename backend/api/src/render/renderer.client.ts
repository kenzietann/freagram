import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  RENDERER_TOKEN_HEADER,
  type RendererJob,
  type RendererResult,
  type ValidationResultDto,
} from '@freagram/shared';
import { AppConfig } from '../config/app-config';

/** Seconds a client is told to wait when the renderer is at capacity. */
const BUSY_RETRY_AFTER_SECONDS = 2;

function rendererBusy(): HttpException {
  return new HttpException(
    {
      code: 'renderer_busy',
      message:
        'Too many diagrams are being rendered right now. Try again in a moment.',
      retryAfterSeconds: BUSY_RETRY_AFTER_SECONDS,
    },
    HttpStatus.SERVICE_UNAVAILABLE,
  );
}

function renderTimeout(): GatewayTimeoutException {
  return new GatewayTimeoutException({
    code: 'render_timeout',
    message:
      'The diagram took too long to render. Very large diagrams may need to be split up.',
  });
}

/**
 * The API's side of the conversation with the renderer service — the only
 * code that talks to it. Diagram source is sent, never logged.
 */
@Injectable()
export class RendererClient {
  private readonly logger = new Logger('RendererClient');

  constructor(private readonly config: AppConfig) {}

  /** Draws a diagram. A diagram with an error is a normal result (`ok: false`). */
  render(job: RendererJob): Promise<RendererResult> {
    return this.post<RendererResult>('/render', job);
  }

  validate(code: string): Promise<ValidationResultDto> {
    return this.post<ValidationResultDto>('/validate', { code });
  }

  private async post<T>(path: string, body: object): Promise<T> {
    const { url, token, requestTimeoutMs } = this.config.renderer;
    let response: Response;
    try {
      response = await fetch(`${url}${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(token && { [RENDERER_TOKEN_HEADER]: token }),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(requestTimeoutMs),
        // The renderer never redirects; following one could only be a trick.
        redirect: 'error',
      });
    } catch (error) {
      // Not `instanceof`: the abort error is a DOMException, which need not
      // share a realm (or a prototype chain) with this module's `Error`.
      const name =
        typeof error === 'object' && error !== null && 'name' in error
          ? String((error as { name: unknown }).name)
          : typeof error;
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw renderTimeout();
      }
      this.logger.error(`The renderer cannot be reached (${name})`);
      throw new ServiceUnavailableException({
        code: 'renderer_unavailable',
        message: 'The rendering service is not available right now.',
      });
    }

    if (response.ok) return (await response.json()) as T;

    // Drain the body so the connection can be reused.
    const failure = (await response.json().catch(() => null)) as {
      code?: string;
    } | null;
    if (response.status === 504) throw renderTimeout();
    if (response.status === 503 && failure?.code === 'renderer_busy') {
      throw rendererBusy();
    }
    if (response.status === 503) {
      throw new ServiceUnavailableException({
        code: 'renderer_unavailable',
        message: 'The rendering service is not available right now.',
      });
    }
    // 400 (we sent something it rejects), 401 (token mismatch), 5xx: all of
    // these are our deployment's problem, not the caller's.
    this.logger.error(
      `The renderer answered ${response.status}${failure?.code ? ` (${failure.code})` : ''}`,
    );
    throw new BadGatewayException({
      code: 'render_failed',
      message: 'The diagram could not be rendered.',
    });
  }
}
