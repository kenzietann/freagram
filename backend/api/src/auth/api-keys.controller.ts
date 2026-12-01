import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';
import type { ApiKeyDto, CreatedApiKeyDto } from '@freagram/shared';
import { UuidPipe } from '../common/http';
import { CreateApiKeyBody } from './api-keys.dto';
import { ApiKeysService } from './api-keys.service';
import { CurrentPrincipal, SessionOnly } from './decorators';
import type { Principal } from './principal';
import { ApiExcludeController } from '@nestjs/swagger';

/**
 * Managing API keys is for a person signed in to the web app. A key can
 * never list, create or revoke keys — a leaked key must not be able to mint
 * its own successors.
 */
@ApiExcludeController()
@SessionOnly()
@Controller('v1/api-keys')
export class ApiKeysController {
  constructor(private readonly apiKeys: ApiKeysService) {}

  @Get()
  list(@CurrentPrincipal() principal: Principal): Promise<ApiKeyDto[]> {
    return this.apiKeys.list(principal.userId);
  }

  /** Creates a key. The response is the only time the key is shown. */
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Body() body: CreateApiKeyBody,
  ): Promise<CreatedApiKeyDto> {
    return this.apiKeys.create(principal.userId, body);
  }

  @Delete(':id')
  @HttpCode(204)
  revoke(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<void> {
    return this.apiKeys.revoke(principal.userId, id);
  }
}
