import { Module, type OnApplicationBootstrap } from '@nestjs/common';
import { RendererConfig } from '../config/renderer-config';
import { ChromiumPageFactory } from '../render/chromium-page.factory';
import { PagePool } from '../render/page-pool';
import { RenderController } from '../render/render.controller';
import { RENDER_PAGE_FACTORY } from '../render/render-page';
import { RenderService } from '../render/render.service';
import { RendererTokenGuard } from '../render/token.guard';
import { HealthController } from './health.controller';

@Module({
  controllers: [HealthController, RenderController],
  providers: [
    { provide: RendererConfig, useFactory: () => RendererConfig.fromEnv() },
    { provide: RENDER_PAGE_FACTORY, useClass: ChromiumPageFactory },
    PagePool,
    RenderService,
    RendererTokenGuard,
  ],
})
export class AppModule implements OnApplicationBootstrap {
  constructor(private readonly pool: PagePool) {}

  onApplicationBootstrap(): void {
    // Not awaited: the service answers its health check while Chromium starts.
    void this.pool.warmUp();
  }
}
