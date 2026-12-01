import { Injectable } from '@nestjs/common';
import type {
  RendererJob,
  RendererResult,
  ValidationResultDto,
} from '@freagram/shared';
import { PagePool } from './page-pool';

/** Draws and checks diagrams on the pool's browser pages. */
@Injectable()
export class RenderService {
  constructor(private readonly pool: PagePool) {}

  render(job: RendererJob): Promise<RendererResult> {
    return this.pool.run((page) => page.render(job));
  }

  validate(code: string): Promise<ValidationResultDto> {
    return this.pool.run((page) => page.validate(code));
  }
}
