import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { AccessRole } from '@freagram/shared';
import { DataSource } from 'typeorm';
import type { Principal } from '../auth/principal';
import { Diagram } from '../database/entities';

const RANK: Record<AccessRole, number> = { viewer: 1, editor: 2, owner: 3 };

export interface DiagramAccess {
  diagram: Diagram;
  role: AccessRole;
}

export function diagramNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'diagram_not_found',
    message: 'Diagram not found',
  });
}

/**
 * The single place that decides who may do what with a diagram. Every code
 * path that reads or changes a diagram — REST, MCP, WebSocket — goes through
 * `require()`.
 *
 * A diagram the caller has no access to is reported as "not found", never as
 * "forbidden", so that ids cannot be probed for existence.
 */
@Injectable()
export class DiagramAccessService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * Loads the diagram if the principal holds at least the `needed` role.
   *
   * @throws NotFoundException  no such diagram, or no access to it at all
   * @throws ForbiddenException access exists but is too weak (e.g. a viewer
   *                            trying to edit)
   */
  async require(
    principal: Principal,
    diagramId: string,
    needed: AccessRole,
    options: { includeTrashed?: boolean } = {},
  ): Promise<DiagramAccess> {
    const diagram = await this.dataSource
      .getRepository(Diagram)
      .findOne({ where: { id: diagramId }, withDeleted: true });
    if (!diagram) throw diagramNotFound();

    const role = this.roleOf(principal, diagram);
    if (!role) throw diagramNotFound();

    // The trash belongs to the owner alone.
    if (diagram.deletedAt && !(options.includeTrashed && role === 'owner')) {
      throw diagramNotFound();
    }

    if (RANK[role] < RANK[needed]) {
      throw new ForbiddenException({
        code: 'insufficient_access',
        message:
          needed === 'owner'
            ? 'Only the owner of this diagram can do that'
            : 'You have view-only access to this diagram',
      });
    }
    return { diagram, role };
  }

  /** The principal's role on the diagram, or null if they have none. */
  roleOf(principal: Principal, diagram: Diagram): AccessRole | null {
    if (diagram.ownerId === principal.userId) return 'owner';
    return null;
  }
}
