import { inflateSync } from 'node:zlib';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { RENDERER_TOKEN_HEADER, type RendererJob } from '@freagram/shared';
import request from 'supertest';
import { AppModule } from '../src/app/app.module';
import { configureApp } from '../src/app/configure-app';

export const TOKEN = 'renderer-test-token-0123456789';

export interface TestRenderer {
  app: NestExpressApplication;
  post(path: '/render' | '/validate', body: object): request.Test;
  render(job: Partial<RendererJob> & { code: string }): request.Test;
  close(): Promise<void>;
}

/** Boots the real renderer (real Chromium) with the given settings. */
export async function startRenderer(
  env: Record<string, string> = {},
): Promise<TestRenderer> {
  const settings: Record<string, string> = {
    NODE_ENV: 'test',
    RENDERER_TOKEN: TOKEN,
    ...env,
  };
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(settings)) {
    previous.set(key, process.env[key]);
    process.env[key] = value;
  }

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
    logger: ['error', 'warn'],
  });
  configureApp(app);
  await app.init();

  const post = (path: '/render' | '/validate', body: object) =>
    request(app.getHttpServer())
      .post(path)
      .set(RENDERER_TOKEN_HEADER, TOKEN)
      .send(body);

  return {
    app,
    post,
    render: (job) =>
      post('/render', {
        format: 'svg',
        theme: 'default',
        layout: 'elk',
        scale: 1,
        background: 'solid',
        ...job,
      }),
    close: async () => {
      await app.close();
      for (const [key, value] of previous) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    },
  };
}

export interface PngFacts {
  width: number;
  height: number;
  /** 6 = RGBA. */
  colorType: number;
  /** The top-left pixel. */
  corner: [number, number, number, number];
}

/** Reads the header and the first pixel of a PNG, with no dependencies. */
export function inspectPng(bytes: Buffer): PngFacts {
  const signature = bytes.subarray(0, 8).toString('hex');
  if (signature !== '89504e470d0a1a0a') throw new Error('not a PNG');

  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = -1;
  const data: Buffer[] = [];
  while (offset < bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.subarray(offset + 4, offset + 8).toString('latin1');
    const body = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      colorType = body[9];
    } else if (type === 'IDAT') {
      data.push(body);
    }
    offset += 12 + length;
  }
  // The first byte of a scanline is its filter; whatever the filter, the
  // first pixel of the first line has no neighbours and is stored as it is.
  const pixels = inflateSync(Buffer.concat(data));
  return {
    width,
    height,
    colorType,
    corner: [pixels[1], pixels[2], pixels[3], pixels[4]],
  };
}

export function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((start) =>
    parseInt(value.slice(start, start + 2), 16),
  ) as [number, number, number];
}
