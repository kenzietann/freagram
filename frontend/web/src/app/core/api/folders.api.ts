import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  CreateFolderDto,
  FolderDto,
  UpdateFolderDto,
} from '@freagram/shared';
import { firstValueFrom } from 'rxjs';

/** Thin, typed client for `/api/v1/folders`. */
@Injectable({ providedIn: 'root' })
export class FoldersApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/folders';

  list(): Promise<FolderDto[]> {
    return firstValueFrom(this.http.get<FolderDto[]>(this.base));
  }

  create(body: CreateFolderDto): Promise<FolderDto> {
    return firstValueFrom(this.http.post<FolderDto>(this.base, body));
  }

  update(id: string, body: UpdateFolderDto): Promise<FolderDto> {
    return firstValueFrom(
      this.http.patch<FolderDto>(`${this.base}/${id}`, body),
    );
  }

  /** Deletes the folder tree; its diagrams move to the trash. */
  remove(id: string): Promise<{ trashed: number }> {
    return firstValueFrom(
      this.http.delete<{ trashed: number }>(`${this.base}/${id}`),
    );
  }
}
