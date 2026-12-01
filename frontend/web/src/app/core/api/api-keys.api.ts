import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  ApiKeyDto,
  CreateApiKeyDto,
  CreatedApiKeyDto,
} from '@freagram/shared';
import { firstValueFrom } from 'rxjs';

/** Typed client for `/api/v1/api-keys`. */
@Injectable({ providedIn: 'root' })
export class ApiKeysApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/api-keys';

  list(): Promise<ApiKeyDto[]> {
    return firstValueFrom(this.http.get<ApiKeyDto[]>(this.base));
  }

  /** The answer is the only time the key itself is available. */
  create(body: CreateApiKeyDto): Promise<CreatedApiKeyDto> {
    return firstValueFrom(this.http.post<CreatedApiKeyDto>(this.base, body));
  }

  revoke(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/${id}`));
  }
}
