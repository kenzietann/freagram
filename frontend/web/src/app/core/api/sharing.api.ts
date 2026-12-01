import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  CollaboratorDto,
  CreateShareLinkDto,
  DiagramSharingDto,
  InvitationDto,
  InviteCollaboratorDto,
  InviteResultDto,
  JoinedDiagramDto,
  ShareLinkDto,
  ShareRole,
  SharedDiagramDto,
} from '@freagram/shared';
import { firstValueFrom } from 'rxjs';

/** Typed client for the sharing endpoints. */
@Injectable({ providedIn: 'root' })
export class SharingApi {
  private readonly http = inject(HttpClient);
  private readonly base = (diagramId: string) =>
    `/api/v1/diagrams/${diagramId}`;

  overview(diagramId: string): Promise<DiagramSharingDto> {
    return firstValueFrom(
      this.http.get<DiagramSharingDto>(`${this.base(diagramId)}/sharing`),
    );
  }

  invite(
    diagramId: string,
    body: InviteCollaboratorDto,
  ): Promise<InviteResultDto> {
    return firstValueFrom(
      this.http.post<InviteResultDto>(
        `${this.base(diagramId)}/collaborators`,
        body,
      ),
    );
  }

  setCollaboratorRole(
    diagramId: string,
    userId: string,
    role: ShareRole,
  ): Promise<CollaboratorDto> {
    return firstValueFrom(
      this.http.patch<CollaboratorDto>(
        `${this.base(diagramId)}/collaborators/${userId}`,
        { role },
      ),
    );
  }

  removeCollaborator(diagramId: string, userId: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${this.base(diagramId)}/collaborators/${userId}`),
    );
  }

  /** Gives up the caller's own access to someone else's diagram. */
  leave(diagramId: string): Promise<void> {
    return this.removeCollaborator(diagramId, 'me');
  }

  setInvitationRole(
    diagramId: string,
    invitationId: string,
    role: ShareRole,
  ): Promise<InvitationDto> {
    return firstValueFrom(
      this.http.patch<InvitationDto>(
        `${this.base(diagramId)}/invitations/${invitationId}`,
        { role },
      ),
    );
  }

  cancelInvitation(diagramId: string, invitationId: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(
        `${this.base(diagramId)}/invitations/${invitationId}`,
      ),
    );
  }

  createLink(
    diagramId: string,
    body: CreateShareLinkDto,
  ): Promise<ShareLinkDto> {
    return firstValueFrom(
      this.http.post<ShareLinkDto>(`${this.base(diagramId)}/share-links`, body),
    );
  }

  revokeLink(diagramId: string, linkId: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${this.base(diagramId)}/share-links/${linkId}`),
    );
  }

  /** What a share link shows. Works without being signed in. */
  open(token: string): Promise<SharedDiagramDto> {
    return firstValueFrom(
      this.http.get<SharedDiagramDto>(
        `/api/v1/shared/${encodeURIComponent(token)}`,
      ),
    );
  }

  /** Adds the diagram behind a link to the caller's "Shared with me". */
  join(token: string): Promise<JoinedDiagramDto> {
    return firstValueFrom(
      this.http.post<JoinedDiagramDto>(
        `/api/v1/shared/${encodeURIComponent(token)}/join`,
        null,
      ),
    );
  }
}
