import type { EntityManager } from 'typeorm';
import { normalizeEmail } from '../database/entities';

/**
 * Turns invitations waiting for any of `emails` into real access for `userId`.
 *
 * Call it only with addresses a sign-in provider has vouched for: owning the
 * address is what entitles someone to the invitation.
 *
 * If two invitations for the same diagram are claimed at once, or the person
 * is already a collaborator, the stronger role wins. Invitations to a diagram
 * the person owns are simply dropped.
 *
 * @returns how many diagrams the user gained (or kept) access to
 */
export async function claimInvitations(
  manager: EntityManager,
  userId: string,
  emails: ReadonlyArray<string | null | undefined>,
): Promise<number> {
  const addresses = [
    ...new Set(
      emails
        .filter((email): email is string => !!email)
        .map((email) => normalizeEmail(email)),
    ),
  ];
  if (addresses.length === 0) return 0;

  const rows: unknown[] = await manager.query(
    `WITH claimed AS (
       DELETE FROM diagram_invitations i
        WHERE i.email = ANY($2::text[])
        RETURNING i.diagram_id, i.email, i.role, i.invited_by_user_id
     )
     INSERT INTO collaborators (diagram_id, user_id, email, role, invited_by_user_id)
     SELECT DISTINCT ON (c.diagram_id)
            c.diagram_id, $1::uuid, c.email, c.role, c.invited_by_user_id
       FROM claimed c
       JOIN diagrams d ON d.id = c.diagram_id
      WHERE d.owner_id <> $1::uuid
      ORDER BY c.diagram_id, (c.role = 'editor') DESC
     ON CONFLICT ON CONSTRAINT uq_collaborators_diagram_user DO UPDATE
       SET role = CASE
                    WHEN EXCLUDED.role = 'editor' THEN 'editor'
                    ELSE collaborators.role
                  END
     RETURNING id`,
    [userId, addresses],
  );
  return rows.length;
}
