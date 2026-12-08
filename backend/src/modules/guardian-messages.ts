// Messages to guardians about attendance (outbox). A tap only writes rows here, inside its own transaction; the
// worker sends them later. No WhatsApp provider has been chosen yet (open decision 13), so the only sender
// records that a message would have gone out.
import { whatsappNumber } from '../common/phone.js';
import { localDay, localTime } from '../common/school-time.js';
import type { Db, Tx } from '../database/db.js';
import type { GuardianMessageKind, MessageStatus } from '../generated/prisma/client.js';

const ZONES: Record<string, string> = { 'Asia/Jakarta': 'WIB', 'Asia/Pontianak': 'WIB', 'Asia/Makassar': 'WITA', 'Asia/Jayapura': 'WIT' };
const WHAT: Record<GuardianMessageKind, string> = {
  ARRIVAL: 'tiba di',
  LATE: 'tiba terlambat di',
  DEPARTURE: 'pulang dari',
};

/**
 * One message per guardian of the student. The unique key (student, guardian, date, kind) keeps a replayed tap from
 * writing a second one. A guardian without a usable number gets a SKIPPED row, so the school can see who was missed.
 */
export async function queueGuardianMessages(
  tx: Tx,
  input: { schoolId: string; studentId: string; kind: GuardianMessageKind; moment: Date; timezone: string },
): Promise<number> {
  const { schoolId, studentId, kind, moment, timezone } = input;
  const student = await tx.student.findFirst({
    where: { schoolId, id: studentId },
    select: { fullName: true, guardians: { select: { guardian: { select: { id: true, fullName: true, phone: true } } } } },
  });
  if (!student?.guardians.length) return 0;
  const school = await tx.school.findUniqueOrThrow({ where: { id: schoolId }, select: { name: true } });
  const when = new Intl.DateTimeFormat('id-ID', { timeZone: timezone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(moment);
  const clock = [localTime(moment, timezone).replace(':', '.'), ZONES[timezone]].filter(Boolean).join(' ');
  const date = new Date(localDay(moment, timezone));

  const made = await tx.guardianMessage.createMany({
    data: student.guardians.map(({ guardian }) => {
      const phone = whatsappNumber(guardian.phone);
      return {
        schoolId,
        studentId,
        guardianId: guardian.id,
        date,
        kind,
        phone,
        status: phone ? ('PENDING' as const) : ('SKIPPED' as const),
        body: `Yth. ${guardian.fullName}, ${student.fullName} tercatat ${WHAT[kind]} ${school.name} pada ${when} pukul ${clock}. Pesan otomatis dari sistem absensi sekolah.`,
      };
    }),
    skipDuplicates: true,
  });
  return made.count;
}

export interface WhatsAppSender {
  /** True when nothing actually reaches WhatsApp. */
  readonly simulated: boolean;
  send(phone: string, body: string): Promise<void>;
}

/** Stands in for a provider. Logs a masked number only: message text is personal data. */
export class SimulatedWhatsAppSender implements WhatsAppSender {
  readonly simulated = true;

  constructor(private readonly log: (line: string) => void = console.log) {}

  async send(phone: string): Promise<void> {
    this.log(`WhatsApp (simulasi) ke ${phone.slice(0, 4)}****${phone.slice(-3)}`);
  }
}

/** A message that keeps failing stops being retried after this many tries. */
export const MAX_ATTEMPTS = 5;

/**
 * Sends what is waiting, school by school, each under its own Row-Level Security scope. Meant for a single worker
 * process: two workers running at once could send the same message twice.
 */
export async function dispatchPending(db: Db, sender: WhatsAppSender, batch = 50): Promise<number> {
  const schools = await db.global.school.findMany({ where: { status: 'ACTIVE' }, select: { id: true }, orderBy: { id: 'asc' } });
  let sent = 0;
  for (const { id: schoolId } of schools) {
    const waiting = await db.run({ schoolId }, (tx) =>
      tx.guardianMessage.findMany({
        where: { schoolId, status: 'PENDING' },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: batch,
        select: { id: true, phone: true, body: true, attempts: true },
      }),
    );
    for (const message of waiting) {
      let outcome: { status: MessageStatus; sentAt?: Date; simulated?: boolean; lastError: string | null };
      try {
        await sender.send(message.phone!, message.body);
        outcome = { status: 'SENT', sentAt: new Date(), simulated: sender.simulated, lastError: null };
        sent += 1;
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        outcome = { status: message.attempts + 1 >= MAX_ATTEMPTS ? 'FAILED' : 'PENDING', lastError: reason.slice(0, 300) };
      }
      await db.run({ schoolId }, (tx) =>
        tx.guardianMessage.updateMany({ where: { schoolId, id: message.id, status: 'PENDING' }, data: { ...outcome, attempts: { increment: 1 } } }),
      );
    }
  }
  return sent;
}
