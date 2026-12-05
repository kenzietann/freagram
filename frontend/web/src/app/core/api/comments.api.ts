import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  CommentPersonDto,
  CommentThreadDto,
  CreateCommentThreadDto,
  ReplyToCommentDto,
} from '@freagram/shared';
import { firstValueFrom } from 'rxjs';

/** Typed client for a diagram's comments. */
@Injectable({ providedIn: 'root' })
export class CommentsApi {
  private readonly http = inject(HttpClient);
  private readonly base = (diagramId: string) =>
    `/api/v1/diagrams/${diagramId}/comments`;

  list(diagramId: string): Promise<CommentThreadDto[]> {
    return firstValueFrom(
      this.http.get<CommentThreadDto[]>(this.base(diagramId)),
    );
  }

  create(
    diagramId: string,
    body: CreateCommentThreadDto,
  ): Promise<CommentThreadDto> {
    return firstValueFrom(
      this.http.post<CommentThreadDto>(this.base(diagramId), body),
    );
  }

  reply(
    diagramId: string,
    threadId: string,
    body: ReplyToCommentDto,
  ): Promise<CommentThreadDto> {
    return firstValueFrom(
      this.http.post<CommentThreadDto>(
        `${this.base(diagramId)}/${threadId}/replies`,
        body,
      ),
    );
  }

  resolve(
    diagramId: string,
    threadId: string,
    resolved: boolean,
  ): Promise<CommentThreadDto> {
    return firstValueFrom(
      this.http.post<CommentThreadDto>(
        `${this.base(diagramId)}/${threadId}/resolve`,
        { resolved },
      ),
    );
  }

  edit(
    diagramId: string,
    commentId: string,
    body: string,
  ): Promise<CommentThreadDto> {
    return firstValueFrom(
      this.http.patch<CommentThreadDto>(
        `${this.base(diagramId)}/items/${commentId}`,
        { body },
      ),
    );
  }

  remove(diagramId: string, commentId: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${this.base(diagramId)}/items/${commentId}`),
    );
  }

  people(diagramId: string): Promise<CommentPersonDto[]> {
    return firstValueFrom(
      this.http.get<CommentPersonDto[]>(`${this.base(diagramId)}/people`),
    );
  }
}
