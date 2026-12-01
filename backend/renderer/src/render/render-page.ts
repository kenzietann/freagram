import type {
  RendererJob,
  RendererResult,
  ValidationResultDto,
} from '@freagram/shared';

/** One browser page that can draw diagrams. */
export interface RenderPage {
  render(job: RendererJob): Promise<RendererResult>;
  validate(code: string): Promise<ValidationResultDto>;
  /** Closes the page for good. Must not throw. */
  close(): Promise<void>;
}

/** Where pages come from. The pool does not care what is behind them. */
export interface RenderPageFactory {
  create(): Promise<RenderPage>;
  /** Releases everything the factory holds (the browser). Must not throw. */
  shutdown(): Promise<void>;
  /** Whether the engine behind the pages is currently running. */
  readonly state: 'idle' | 'up' | 'down';
}

export const RENDER_PAGE_FACTORY = Symbol('RenderPageFactory');
