/** Every page is busy and the waiting line is full. */
export class RendererBusyError extends Error {
  constructor() {
    super('The renderer is at capacity.');
    this.name = 'RendererBusyError';
  }
}

/** A diagram took longer than it is allowed to. */
export class RenderTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`The diagram took longer than ${timeoutMs} ms to draw.`);
    this.name = 'RenderTimeoutError';
  }
}

/** The pool is shutting down, or its browser could not be started. */
export class RendererUnavailableError extends Error {
  constructor(message = 'The renderer is not available.') {
    super(message);
    this.name = 'RendererUnavailableError';
  }
}
