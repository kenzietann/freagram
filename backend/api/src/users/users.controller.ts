import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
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
import { CurrentPrincipal } from '../auth/decorators';
import type { Principal } from '../auth/principal';
import { SessionService } from '../auth/session.service';
import { AppConfig } from '../config/app-config';
import { UpdateProfileBody } from './dto';
import { UsersService, toUserDto } from './users.service';

function authContext(principal: Principal): AuthContextDto {
  return principal.kind === 'apiKey'
    ? {
        kind: 'apiKey',
        keyName: principal.apiKeyName,
        scopes: [...principal.scopes],
      }
    : { kind: 'session' };
}

/** Account management is for people in the web app, not for API keys. */
function requireSession(
  principal: Principal,
): asserts principal is Extract<Principal, { kind: 'user' }> {
  if (principal.kind !== 'user') {
    throw new ForbiddenException({
      code: 'session_required',
      message: 'This action is only available when signed in to the web app',
    });
  }
}

@Controller('v1/me')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionService,
    private readonly config: AppConfig,
  ) {}

  @Get()
  async me(@CurrentPrincipal() principal: Principal): Promise<MeDto> {
    const [user, accounts] = await Promise.all([
      this.users.getById(principal.userId),
      this.users.listAccounts(principal.userId),
    ]);
    return { user: toUserDto(user), accounts, auth: authContext(principal) };
  }

  @Patch()
  async update(
    @CurrentPrincipal() principal: Principal,
    @Body() body: UpdateProfileBody,
  ): Promise<UserDto> {
    requireSession(principal);
    return toUserDto(await this.users.updateName(principal.userId, body.name));
  }

  @Delete('accounts/:provider')
  @HttpCode(204)
  async disconnect(
    @CurrentPrincipal() principal: Principal,
    @Param('provider') provider: string,
  ): Promise<void> {
    requireSession(principal);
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
  @HttpCode(204)
  async remove(
    @CurrentPrincipal() principal: Principal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    requireSession(principal);
    await this.sessions.revokeSession(principal.sessionId);
    await this.users.deleteAccount(principal.userId);
    clearSessionCookies(response, this.config);
  }
}
