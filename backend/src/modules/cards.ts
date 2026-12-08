// Card numbers the system makes for students, so nobody types them one by one. See ADR 0012.
import { randomBytes } from 'node:crypto';
import type { Tx } from '../database/db.js';

/** Bytes in a card number: 5 bytes are 10 hexadecimal characters, the length of a common 125 kHz card ID. */
export const CARD_NUMBER_BYTES = 5;
const ATTEMPTS = 5;

/** Random, not counted up, so a card number says nothing about its neighbours. It is still an identifier, not a secret. */
export const newCardNumber = () => randomBytes(CARD_NUMBER_BYTES).toString('hex').toUpperCase();

/**
 * Gives every listed student without an active card a new card number, and returns who got which.
 * Students that already have an active card are left alone, so calling this twice changes nothing.
 */
export async function issueStudentCards(tx: Tx, input: { schoolId: string; studentIds: string[]; userId: string }) {
  const { schoolId, userId } = input;
  if (!input.studentIds.length) return new Map<string, string>();
  // One issuer per school at a time, so two administrators cannot give the same student two cards.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`cards:${schoolId}`}))`;
  const holding = await tx.accessCredential.findMany({
    where: { schoolId, kind: 'RFID_CARD', status: 'ACTIVE', studentId: { in: input.studentIds } },
    select: { studentId: true },
  });
  const covered = new Set(holding.map((row) => row.studentId));
  let waiting = [...new Set(input.studentIds)].filter((id) => !covered.has(id));
  const issued = new Map<string, string>();
  for (let attempt = 0; attempt < ATTEMPTS && waiting.length; attempt += 1) {
    const rows = waiting.map((studentId) => ({ schoolId, kind: 'RFID_CARD' as const, identifier: newCardNumber(), studentId, createdByUserId: userId }));
    // A number that is already taken is skipped here and drawn again on the next round.
    await tx.accessCredential.createMany({ data: rows, skipDuplicates: true });
    const made = await tx.accessCredential.findMany({
      where: { schoolId, kind: 'RFID_CARD', identifier: { in: rows.map((row) => row.identifier) }, studentId: { in: waiting } },
      select: { studentId: true, identifier: true },
    });
    for (const row of made) issued.set(row.studentId!, row.identifier);
    waiting = waiting.filter((id) => !issued.has(id));
  }
  if (waiting.length) throw new Error(`Nomor kartu tidak dapat dibuat untuk ${waiting.length} siswa.`);
  return issued;
}
