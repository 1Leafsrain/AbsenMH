import type { Tx } from '../database/db.js';

export interface AuditEntry {
  schoolId?: string | null;
  actorUserId?: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  result?: 'success' | 'failure';
  requestId?: string;
  ip?: string;
}

/**
 * Written in the same transaction as the change it records.
 * createMany avoids RETURNING, which Row-Level Security would reject for rows without a school.
 */
export async function audit(tx: Tx, entry: AuditEntry): Promise<void> {
  await tx.auditLog.createMany({ data: [entry] });
}
