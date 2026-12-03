import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  OAuthAuthorizeAnswerDto,
  OAuthConnectionDto,
  OAuthDecisionDto,
  OAuthRedirectDto,
} from '@freagram/shared';
import { firstValueFrom } from 'rxjs';

/**
 * Typed client for `/api/v1/oauth`: the consent page, and the AI apps
 * connected by signing in.
 */
@Injectable({ providedIn: 'root' })
export class OAuthApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/oauth';

  /** What to ask about an authorization request (its query, as the app sent it). */
  describe(query: string): Promise<OAuthAuthorizeAnswerDto> {
    return firstValueFrom(
      this.http.get<OAuthAuthorizeAnswerDto>(`${this.base}/authorize`, {
        params: new HttpParams({ fromString: query }),
      }),
    );
  }

  decide(body: OAuthDecisionDto): Promise<OAuthRedirectDto> {
    return firstValueFrom(
      this.http.post<OAuthRedirectDto>(`${this.base}/authorize`, body),
    );
  }

  connections(): Promise<OAuthConnectionDto[]> {
    return firstValueFrom(
      this.http.get<OAuthConnectionDto[]>(`${this.base}/connections`),
    );
  }

  disconnect(id: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${this.base}/connections/${id}`),
    );
  }
}
