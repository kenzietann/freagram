import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Res,
} from '@nestjs/common';
import {
  type AuthContextDto,
  type MeDto,
  type UserDto,
  isOAuthProvider,
} from '@freagram/shared';
import type { Response } from 'express';
import { clearSessionCookies } from '../auth/cookies';
import {
  CurrentPrincipal,
  CurrentSession,
  RequireScope,
  SessionOnly,
} from '../auth/decorators';
import type { Principal, UserPrincipal } from '../auth/principal';
import { SessionService } from '../auth/session.service';
import { AppConfig } from '../config/app-config';
import { UpdateProfileBody } from './dto';
import { UsersService, toUserDto } from './users.service';
import {
  ApiExcludeEndpoint,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { MeModel } from '../openapi/api.models';
import { ApiErrors } from '../openapi/decorators';

function authContext(principal: Principal): AuthContextDto {
  return principal.kind === 'apiKey'
    ? {
        kind: 'apiKey',
        keyName: principal.apiKeyName,
        scopes: [...principal.scopes],
      }
    : { kind: 'session' };
}

@ApiTags('Account')
@Controller('v1/me')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionService,
    private readonly config: AppConfig,
  ) {}

  /** Who the caller is. Any valid API key may ask. */
  @Get()
  @RequireScope(null)
  @ApiOperation({ summary: 'Who am I?' })
  @ApiErrors()
  @ApiResponse({ status: 200, type: MeModel })
  async me(@CurrentPrincipal() principal: Principal): Promise<MeDto> {
    const [user, accounts] = await Promise.all([
      this.users.getById(principal.userId),
      this.users.listAccounts(principal.userId),
    ]);
    return { user: toUserDto(user), accounts, auth: authContext(principal) };
  }

  @Patch()
  @SessionOnly()
  @ApiExcludeEndpoint()
  async update(
    @CurrentPrincipal() principal: Principal,
    @Body() body: UpdateProfileBody,
  ): Promise<UserDto> {
    return toUserDto(await this.users.updateName(principal.userId, body.name));
  }

  @Delete('accounts/:provider')
  @SessionOnly()
  @ApiExcludeEndpoint()
  @HttpCode(204)
  async disconnect(
    @CurrentPrincipal() principal: Principal,
    @Param('provider') provider: string,
  ): Promise<void> {
    if (!isOAuthProvider(provider)) {
      throw new BadRequestException({
        code: 'unknown_provider',
        message: 'Unknown sign-in provider',
      });
    }
    await this.users.disconnectAccount(principal.userId, provider);
  }

  /** Deletes the account and all of its data. Irreversible. */
  @Delete()
  @SessionOnly()
  @ApiExcludeEndpoint()
  @HttpCode(204)
  async remove(
    @CurrentSession() principal: UserPrincipal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.sessions.revokeSession(principal.sessionId);
    await this.users.deleteAccount(principal.userId);
    clearSessionCookies(response, this.config);
  }
}
