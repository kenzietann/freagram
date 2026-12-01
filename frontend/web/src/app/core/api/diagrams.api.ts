import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  CreateDiagramDto,
  DiagramDto,
  DiagramSummaryDto,
  DiagramVersionDto,
  DiagramVersionSummaryDto,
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

  // --- Version history ---------------------------------------------------------------
  listVersions(
    id: string,
    page = 1,
    pageSize = 30,
  ): Promise<Paginated<DiagramVersionSummaryDto>> {
    return firstValueFrom(
      this.http.get<Paginated<DiagramVersionSummaryDto>>(
        `${this.base}/${id}/versions`,
        { params: { page, pageSize } },
      ),
    );
  }

  getVersion(id: string, versionId: string): Promise<DiagramVersionDto> {
    return firstValueFrom(
      this.http.get<DiagramVersionDto>(
        `${this.base}/${id}/versions/${versionId}`,
      ),
    );
  }

  /** Makes a past version current again (as a new history entry). */
  restoreVersion(id: string, versionId: string): Promise<DiagramDto> {
    return firstValueFrom(
      this.http.post<DiagramDto>(
        `${this.base}/${id}/versions/${versionId}/restore`,
        {},
      ),
    );
  }

  emptyTrash(): Promise<{ deleted: number }> {
    return firstValueFrom(
      this.http.delete<{ deleted: number }>('/api/v1/trash'),
    );
  }
}
