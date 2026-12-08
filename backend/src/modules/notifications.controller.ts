// In-app notifications are composed from what already exists. Only the fact that someone has read one is
// stored, under a key that changes when the underlying situation changes.
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { day, localDay, localTime, schoolNow } from '../common/school-time.js';
import { text } from '../common/schemas.js';
import { Db, type Tx } from '../database/db.js';
import { studentsVisibleTo } from '../students/students.service.js';
import { audienceOf, EVERYONE, ownStudent, roleOf, wholeSchool } from './scopes.js';

const readSchema = z.strictObject({ keys: z.array(text(120)).min(1).max(100) });
const DEFAULT_REMIND_DAYS = 7;

interface Item {
  id: string;
  title: string;
  detail: string;
  date: string;
  href: string;
}

async function collect(tx: Tx, auth: AuthContext): Promise<Item[]> {
  const { schoolId } = tenant(auth);
  const role = roleOf(auth);
  const school = wholeSchool(auth);
  const { today, timezone } = await schoolNow(tx, schoolId);
  /** The school's calendar date of a moment; `day` is only for date columns. */
  const on = (moment: Date) => localDay(moment, timezone);
  const inDays = (count: number) => new Date(today.getTime() + count * 86_400_000);
  const items: Item[] = [];
  /** A reminder about a queue: it counts as new again when the number changes or on another day. */
  const queue = (key: string, count: number, title: string, detail: string, href: string) => {
    if (count) items.push({ id: `${key}:${day(today)}:${count}`, title: `${count} ${title}`, detail, date: day(today), href });
  };

  if (role === 'SCHOOL_ADMIN') {
    queue('counseling', await tx.counselingTicket.count({ where: { ...school, reply: null } }), 'pesan konseling menunggu balasan', 'Konseling', '/m/konseling');
    queue('applicants', await tx.applicant.count({ where: { ...school, status: 'REGISTERED' } }), 'pendaftar PPDB belum diverifikasi', 'PPDB', '/m/ppdb');
    queue('payments', await tx.paymentConfirmation.count({ where: { ...school, status: 'PENDING' } }), 'bukti pembayaran menunggu diperiksa', 'Keuangan', '/m/keuangan');
    queue('loans', await tx.bookLoan.count({ where: { ...school, status: 'REQUESTED' } }), 'pengajuan pinjam buku', 'E-Perpus', '/m/pinjam-buku');
    queue('overdue', await tx.bookLoan.count({ where: { ...school, status: 'BORROWED', dueDate: { lt: today } } }), 'buku terlambat dikembalikan', 'E-Perpus', '/m/pinjam-buku');
    queue('orders', await tx.canteenOrder.count({ where: { ...school, status: 'PENDING' } }), 'pesanan kantin belum disiapkan', 'E-Kantin', '/m/pesanan-kantin');
  }
  if (role === 'SCHOOL_ADMIN' || role === 'TEACHER') {
    // For a teacher this is the homeroom class only, the same people who may decide.
    const notices = await tx.leaveRequest.count({ where: { ...school, status: 'PENDING', student: studentsVisibleTo(auth) } });
    queue('leave', notices, 'pengajuan sakit/izin menunggu diputuskan', 'Sakit & Izin', '/m/izin');
  }
  if (role === 'TEACHER') {
    const waiting = await tx.submission.count({ where: { ...school, gradedAt: null, material: { authorUserId: auth.userId } } });
    queue('submissions', waiting, 'tugas siswa belum dinilai', 'Materi & Tugas', '/m/materi');
  }
  if (role === 'STUDENT') {
    const student = await ownStudent(tx, auth);
    if (student.classId) {
      const due = await tx.material.findMany({
        where: {
          ...school, kind: 'ASSIGNMENT', classId: student.classId, dueDate: { gte: today, lte: inDays(14) },
          submissions: { none: { studentId: student.id } },
        },
        orderBy: { dueDate: 'asc' }, take: 5,
      });
      items.push(...due.map((row) => ({ id: `assignment:${row.id}`, title: `Tugas: ${row.title}`, detail: 'Batas pengumpulan', date: day(row.dueDate!), href: '/m/materi' })));
      const exams = await tx.exam.findMany({
        where: { ...school, classId: student.classId, date: { gte: today, lte: inDays(14) }, attempts: { none: { studentId: student.id } } },
        orderBy: { date: 'asc' }, take: 5,
      });
      items.push(...exams.map((row) => ({ id: `exam:${row.id}`, title: `Ujian: ${row.title}`, detail: `Pukul ${row.startTime}`, date: day(row.date), href: '/m/ujian' })));
    }
    const graded = await tx.submission.findMany({
      where: { ...school, studentId: student.id, gradedAt: { gte: inDays(-7) } }, include: { material: { select: { title: true } } }, take: 5,
    });
    items.push(...graded.map((row) => ({ id: `graded:${row.id}:${row.gradedAt!.getTime()}`, title: `Tugas dinilai: ${row.material.title}`, detail: `Nilai ${row.score}`, date: on(row.gradedAt!), href: '/m/materi' })));
    const replied = await tx.counselingTicket.findMany({ where: { ...school, studentId: student.id, repliedAt: { gte: inDays(-7) } }, take: 3 });
    items.push(...replied.map((row) => ({ id: `reply:${row.id}:${row.repliedAt!.getTime()}`, title: `Konseling dibalas: ${row.topic}`, detail: 'Konseling', date: on(row.repliedAt!), href: '/m/konseling' })));
    const books = await tx.bookLoan.findMany({
      where: { ...school, studentId: student.id, status: 'BORROWED', dueDate: { lte: inDays(2) } }, include: { book: { select: { title: true } } },
    });
    items.push(...books.map((row) => ({ id: `loan:${row.id}:${row.dueDate! < today ? 'late' : 'soon'}`, title: `${row.dueDate! < today ? 'Terlambat' : 'Segera'} kembalikan: ${row.book.title}`, detail: 'E-Perpus', date: day(row.dueDate!), href: '/m/pinjam-buku' })));
  }
  if (role === 'STUDENT' || role === 'TEACHER') {
    const ready = await tx.canteenOrder.findMany({ where: { ...school, userId: auth.userId, status: 'READY' }, take: 3 });
    items.push(...ready.map((row) => ({ id: `order:${row.id}`, title: 'Pesanan kantin siap diambil', detail: 'E-Kantin', date: on(row.updatedAt), href: '/m/pesanan-kantin' })));
  }
  if (role === 'STUDENT' || role === 'GUARDIAN') {
    const unpaid = await tx.bill.findMany({
      where: { ...school, status: 'UNPAID', student: studentsVisibleTo(auth) }, orderBy: { dueDate: 'asc' }, take: 5,
    });
    items.push(...unpaid.map((row) => ({ id: `bill:${row.id}`, title: `Tagihan belum lunas: ${row.title}`, detail: 'Jatuh tempo', date: day(row.dueDate), href: '/m/keuangan' })));
    const rejected = await tx.paymentConfirmation.findMany({
      where: { ...school, status: 'REJECTED', reviewedAt: { gte: inDays(-7) }, bill: { status: 'UNPAID', student: studentsVisibleTo(auth) } },
      include: { bill: { select: { title: true } } }, take: 3,
    });
    items.push(...rejected.map((row) => ({ id: `rejected:${row.id}`, title: `Bukti pembayaran ditolak: ${row.bill.title}`, detail: 'Keuangan', date: on(row.reviewedAt!), href: '/m/keuangan' })));
  }
  if (role === 'STUDENT' || role === 'GUARDIAN') {
    const missed = await tx.attendanceMark.findMany({
      where: { ...school, status: 'ABSENT', date: { gte: inDays(-7) }, student: studentsVisibleTo(auth) },
      include: { student: { select: { fullName: true } }, subject: { select: { name: true } } },
      orderBy: { date: 'desc' }, take: 5,
    });
    items.push(...missed.map((row) => ({
      id: `absent:${row.id}`, title: `Tercatat alpa: ${row.student.fullName}`,
      detail: row.subject ? `Pelajaran ${row.subject.name}` : 'Absensi harian', date: day(row.date), href: '/m/absensi',
    })));
    const conduct = await tx.violation.findMany({
      where: { ...school, status: { not: 'DISMISSED' }, createdAt: { gte: inDays(-7) }, student: studentsVisibleTo(auth) },
      include: { student: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' }, take: 3,
    });
    items.push(...conduct.map((row) => ({ id: `violation:${row.id}`, title: `Catatan pelanggaran: ${row.student.fullName}`, detail: row.title, date: on(row.createdAt), href: '/m/pelanggaran' })));
    const decided = await tx.leaveRequest.findMany({
      where: { ...school, reviewedAt: { gte: inDays(-7) }, requestedByUserId: auth.userId, student: studentsVisibleTo(auth) },
      orderBy: { reviewedAt: 'desc' }, take: 3,
    });
    items.push(...decided.map((row) => {
      const outcome = row.cancelledAt ? 'dibatalkan' : row.status === 'APPROVED' ? 'disetujui' : 'ditolak';
      return {
        id: `leave:${row.id}:${outcome}`, title: `Pengajuan ${row.kind === 'SICK' ? 'sakit' : 'izin'} ${outcome}`,
        detail: 'Sakit & Izin', date: on((row.cancelledAt ?? row.reviewedAt)!), href: '/m/izin',
      };
    }));
  }
  if (role === 'GUARDIAN') {
    // Today's taps at the gate, so a family also sees them in the app, with or without WhatsApp.
    const gate = await tx.attendanceMark.findMany({
      where: { ...school, date: today, subjectId: null, student: studentsVisibleTo(auth), OR: [{ arrivedAt: { not: null } }, { departedAt: { not: null } }] },
      include: { student: { select: { fullName: true } } },
      orderBy: { updatedAt: 'desc' }, take: 10,
    });
    for (const row of gate) {
      if (row.departedAt) {
        items.push({ id: `departed:${row.id}`, title: `Pulang dari sekolah: ${row.student.fullName}`, detail: `Pukul ${localTime(row.departedAt, timezone)}`, date: day(today), href: '/m/absensi' });
      }
      if (row.arrivedAt) {
        const title = `${row.status === 'LATE' ? 'Tiba terlambat' : 'Tiba di sekolah'}: ${row.student.fullName}`;
        items.push({ id: `arrived:${row.id}`, title, detail: `Pukul ${localTime(row.arrivedAt, timezone)}`, date: day(today), href: '/m/absensi' });
      }
    }
  }
  const announcements = await tx.announcement.findMany({
    where: { ...school, ...audienceOf(auth), createdAt: { gte: inDays(-14) } }, orderBy: { createdAt: 'desc' }, take: 5,
  });
  items.push(...announcements.map((row) => ({ id: `announcement:${row.id}`, title: row.title, detail: 'Pengumuman', date: on(row.createdAt), href: '/pengumuman' })));
  // Each entry says how long beforehand it wants to be mentioned.
  const events = await tx.agendaEvent.findMany({
    where: { ...school, ...audienceOf(auth), startDate: { gte: today, lte: inDays(30) } }, orderBy: { startDate: 'asc' }, take: 100,
  });
  items.push(
    ...events
      .filter((row) => row.startDate <= inDays(row.remindDays ?? DEFAULT_REMIND_DAYS))
      .slice(0, 5)
      .map((row) => ({ id: `agenda:${row.id}`, title: row.title, detail: 'Agenda', date: day(row.startDate), href: '/agenda' })),
  );
  return items;
}

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly db: Db) {}

  @Roles(...EVERYONE)
  @Get()
  list(@Auth() auth: AuthContext) {
    return this.db.run(tenant(auth), async (tx) => {
      const items = await collect(tx, auth);
      const read = await tx.notificationRead.findMany({
        where: { ...wholeSchool(auth), userId: auth.userId, key: { in: items.map((item) => item.id) } }, select: { key: true },
      });
      const seen = new Set(read.map((row) => row.key));
      return items.map((item) => ({ ...item, read: seen.has(item.id) }));
    });
  }

  /** A read mark belongs to the caller only, so there is nothing to audit. */
  @Roles(...EVERYONE)
  @Post('read')
  @HttpCode(200)
  markRead(@Auth() auth: AuthContext, @Body({ schema: readSchema }) body: z.infer<typeof readSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      await tx.notificationRead.createMany({
        data: body.keys.map((key) => ({ schoolId: scope.schoolId, userId: auth.userId, key })),
        skipDuplicates: true,
      });
      return { read: true };
    });
  }
}
