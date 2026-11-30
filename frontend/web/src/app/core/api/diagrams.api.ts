import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  CreateDiagramDto,
  DiagramDto,
  DiagramSummaryDto,
  ListDiagramsQuery,
  Paginated,
  UpdateDiagramDto,
} from '@freagram/shared';
import { firstValueFrom } from 'rxjs';

/** Thin, typed client for `/api/v1/diagrams`. */
@Injectable({ providedIn: 'root' })
export class DiagramsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/diagrams';

  list(query: ListDiagramsQuery = {}): Promise<Paginated<DiagramSummaryDto>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return firstValueFrom(
      this.http.get<Paginated<DiagramSummaryDto>>(this.base, { params }),
    );
  }

  get(id: string): Promise<DiagramDto> {
    return firstValueFrom(this.http.get<DiagramDto>(`${this.base}/${id}`));
  }

  create(body: CreateDiagramDto = {}): Promise<DiagramDto> {
    return firstValueFrom(this.http.post<DiagramDto>(this.base, body));
  }

  update(id: string, body: UpdateDiagramDto): Promise<DiagramDto> {
    return firstValueFrom(
      this.http.patch<DiagramDto>(`${this.base}/${id}`, body),
    );
  }

  move(id: string, folderId: string | null): Promise<DiagramDto> {
    return firstValueFrom(
      this.http.post<DiagramDto>(`${this.base}/${id}/move`, { folderId }),
    );
  }

  duplicate(id: string): Promise<DiagramDto> {
    return firstValueFrom(
      this.http.post<DiagramDto>(`${this.base}/${id}/duplicate`, null),
    );
  }

  /** Moves the diagram to the trash. */
  trash(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/${id}`));
  }

  restore(id: string): Promise<DiagramDto> {
    return firstValueFrom(
      this.http.post<DiagramDto>(`${this.base}/${id}/restore`, null),
    );
  }

  deletePermanently(id: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${this.base}/${id}`, {
        params: { permanent: 'true' },
      }),
    );
  }

  emptyTrash(): Promise<{ deleted: number }> {
    return firstValueFrom(
      this.http.delete<{ deleted: number }>('/api/v1/trash'),
    );
  }
}
