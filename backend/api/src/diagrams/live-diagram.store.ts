import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { detectDiagramKind } from '@freagram/shared';
import { DataSource } from 'typeorm';
import { Diagram, DiagramCollabState } from '../database/entities';
import { VersionsService } from './versions.service';

/** A diagram's collaboration document, as stored. */
export interface StoredCollabState {
  bytes: Buffer;
  epoch: number;
}

export interface LiveEdit {
  code: string;
  /** The stored version this text was built on. */
  baseVersion: number;
  /** Who typed since the last save… */
  recentEditorIds: readonly string[];
  /** …and everyone who has typed in this stretch of editing so far. */
  togetherEditorIds: readonly string[];
  state: StoredCollabState;
}

export type LiveSaveOutcome =
  | {
      kind: 'saved';
      version: number;
      updatedAt: Date;
      /** Who the history entry is credited to: `together`, next time. */
      creditedEditorIds: string[];
    }
  /** The stored diagram moved on (an API write): merge first, then retry. */
  | { kind: 'conflict' }
  /** Deleted, or in the trash: there is nothing to save to. */
  | { kind: 'gone' };

/**
 * The database as live collaboration sees it.
 *
 * Nothing here checks who is asking: the collaboration module establishes
 * that when a connection is opened and keeps checking while it lasts. (The
 * usual access check cannot be used for saving — it starts by asking for
 * exactly this save.)
 */
@Injectable()
export class LiveDiagramStore {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly versions: VersionsService,
  ) {}

  /** The diagram, unless it is deleted or in the trash. */
  find(diagramId: string): Promise<Diagram | null> {
    return this.dataSource
      .getRepository(Diagram)
      .findOne({ where: { id: diagramId } });
  }

  async loadState(diagramId: string): Promise<StoredCollabState | null> {
    const row = await this.dataSource
      .getRepository(DiagramCollabState)
      .findOne({ where: { diagramId } });
    return row ? { bytes: row.state, epoch: row.epoch } : null;
  }

  /**
   * Saves what people editing live have typed: the text, a history entry in
   * their names, and the collaboration state it belongs to — all or nothing.
   *
   * The write only happens if the stored diagram is still at `baseVersion`,
   * so a change made through the API in the meantime is never overwritten.
   */
  async saveEdit(diagramId: string, edit: LiveEdit): Promise<LiveSaveOutcome> {
    return this.dataSource.transaction(
      async (manager): Promise<LiveSaveOutcome> => {
        const diagrams = manager.getRepository(Diagram);
        const result = await diagrams
          .createQueryBuilder()
          .update(Diagram)
          .set({
            code: edit.code,
            kind: detectDiagramKind(edit.code),
            version: () => '"version" + 1',
            updatedAt: () => 'now()',
          })
          .where('id = :id', { id: diagramId })
          .andWhere('deleted_at IS NULL')
          .andWhere('version = :base', { base: edit.baseVersion })
          .execute();

        const row = await diagrams.findOne({ where: { id: diagramId } });
        if (!row) return { kind: 'gone' };
        if (!result.affected) return { kind: 'conflict' };

        const creditedEditorIds = await this.versions.recordLiveEdit(
          manager,
          row,
          { recent: edit.recentEditorIds, together: edit.togetherEditorIds },
        );
        await manager.getRepository(DiagramCollabState).upsert(
          {
            diagramId,
            state: edit.state.bytes,
            epoch: edit.state.epoch,
            updatedAt: new Date(),
          },
          ['diagramId'],
        );
        return {
          kind: 'saved',
          version: row.version,
          updatedAt: row.updatedAt,
          creditedEditorIds,
        };
      },
    );
  }

  /**
   * Stores the collaboration state on its own: when the document was just
   * built, or after a change made through the API was merged into it.
   *
   * @returns false if the diagram no longer exists
   */
  async saveState(
    diagramId: string,
    state: StoredCollabState,
  ): Promise<boolean> {
    // INSERT … RETURNING answers with the inserted rows.
    const rows: unknown[] = await this.dataSource.query(
      `INSERT INTO diagram_collab_states (diagram_id, state, epoch, updated_at)
       SELECT d.id, $2, $3, now() FROM diagrams d WHERE d.id = $1
           ON CONFLICT (diagram_id) DO UPDATE
          SET state = EXCLUDED.state,
              epoch = EXCLUDED.epoch,
              updated_at = EXCLUDED.updated_at
       RETURNING diagram_id`,
      [diagramId, state.bytes, state.epoch],
    );
    return rows.length > 0;
  }
}
