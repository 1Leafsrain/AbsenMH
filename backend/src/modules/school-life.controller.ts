// Workflows around the plain records: clubs, elections, counseling, bills, admission, promotion,
// exam cards and form choices.
import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { day, schoolNow } from '../common/school-time.js';
import { date, id, text } from '../common/schemas.js';
import { Db } from '../database/db.js';
import { Prisma } from '../generated/prisma/client.js';
import { studentsVisibleTo } from '../students/students.service.js';
import { rupiah } from './resources.js';
import { ADMIN, classesOf, ownStudent, roleOf, STAFF, wholeSchool } from './scopes.js';

const memberSchema = z.strictObject({ studentId: id });
const candidateSchema = z.strictObject({ name: text(120), statement: text(1000).optional() });
const voteSchema = z.strictObject({ candidateId: id });
const ticketSchema = z.strictObject({ topic: text(120), message: text(3000) });
const replySchema = z.strictObject({ reply: text(3000) });
const billSchema = z
  .strictObject({ studentId: id.optional(), classId: id.optional(), title: text(150), amount: rupiah.min(1), dueDate: date })
  .refine((bill) => !!bill.studentId !== !!bill.classId, { message: 'Pilih satu siswa atau satu kelas.' });
const listBillsSchema = z.strictObject({ status: z.enum(['UNPAID', 'PAID']).optional() });
const paySchema = z.strictObject({ note: text(200).optional() });
const acceptSchema = z.strictObject({ studentNumber: text(30) });
const promoteSchema = z.strictObject({ studentIds: z.array(id).min(1).max(100), targetClassId: id.optional() });
const cardSettingSchema = z.strictObject({
  examCardTitle: text(120).optional(),
  examCardNote: text(500).optional(),
  examCardSigner: text(120).optional(),
});
const cardQuerySchema = z.strictObject({ classId: id.optional() });

const studentName = { select: { fullName: true, studentNumber: true } } as const;

@Controller()
export class SchoolLifeController {
  constructor(private readonly db: Db) {}

  /** Choices for the forms, limited to what the signed-in role may see. */
  @Roles(...STAFF)
  @Get('options')
  options(@Auth() auth: AuthContext) {
    return this.db.run(tenant(auth), async (tx) => {
      const admin = roleOf(auth) === 'SCHOOL_ADMIN';
      const subjects = await tx.subject.findMany({ where: wholeSchool(auth), select: { id: true, name: true }, orderBy: { name: 'asc' } });
      const classes = await tx.schoolClass.findMany({
        where: classesOf(auth), select: { id: true, name: true, academicYear: { select: { name: true } } }, orderBy: { name: 'asc' },
      });
      const teachers = admin
        ? await tx.teacher.findMany({ where: wholeSchool(auth), select: { id: true, fullName: true }, orderBy: { fullName: 'asc' } })
        : [];
      const students = await tx.student.findMany({
        where: admin ? { ...wholeSchool(auth), status: 'ACTIVE' } : { ...wholeSchool(auth), classes: { some: { endDate: null, schoolClass: classesOf(auth) } } },
        select: { id: true, fullName: true, studentNumber: true },
        orderBy: { fullName: 'asc' },
        take: 2000,
      });
      return {
        subjects: subjects.map((row) => ({ id: row.id, name: row.name })),
        classes: classes.map((row) => ({ id: row.id, name: `${row.name} (${row.academicYear.name})` })),
        teachers: teachers.map((row) => ({ id: row.id, name: row.fullName })),
        students: students.map((row) => ({ id: row.id, name: `${row.fullName} (${row.studentNumber})` })),
      };
    });
  }

  // Extracurricular membership --------------------------------------------------

  @Roles(...STAFF)
  @Get('extracurriculars/:id/members')
  members(@Auth() auth: AuthContext, @Param('id', { schema: id }) clubId: string) {
    return this.db.run(tenant(auth), async (tx) => {
      const rows = await tx.extracurricularMember.findMany({
        where: { ...wholeSchool(auth), extracurricularId: clubId },
        select: { studentId: true, student: studentName },
        orderBy: { student: { fullName: 'asc' } },
      });
      return rows.map(({ studentId, student }) => ({ studentId, ...student }));
    });
  }

  @Roles('SCHOOL_ADMIN', 'STUDENT')
  @Post('extracurriculars/:id/members')
  join(@Auth() auth: AuthContext, @Param('id', { schema: id }) clubId: string, @Body({ schema: memberSchema.partial() }) body: { studentId?: string }) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const club = await tx.extracurricular.findFirst({ where: { ...wholeSchool(auth), id: clubId }, select: { id: true } });
      if (!club) throw new NotFoundException('Ekstrakurikuler tidak ditemukan.');
      let studentId = body.studentId;
      if (roleOf(auth) === 'STUDENT') studentId = (await ownStudent(tx, auth)).id;
      if (!studentId) throw new BadRequestException('Pilih siswa.');
      await tx.extracurricularMember.createMany({
        data: [{ schoolId: scope.schoolId, extracurricularId: clubId, studentId }], skipDuplicates: true,
      });
      await audit(tx, { ...actor(auth), action: 'extracurricular.join', targetType: 'student', targetId: studentId });
      return { joined: true };
    });
  }

  /** A student removes only themself; the path value is ignored for them. */
  @Roles('SCHOOL_ADMIN', 'STUDENT')
  @Delete('extracurriculars/:id/members/:studentId')
  leave(
    @Auth() auth: AuthContext,
    @Param('id', { schema: id }) clubId: string,
    @Param('studentId', { schema: z.union([id, z.literal('me')]) }) requested: string,
  ) {
    return this.db.run(tenant(auth), async (tx) => {
      const studentId = roleOf(auth) === 'STUDENT' ? (await ownStudent(tx, auth)).id : id.parse(requested);
      const { count } = await tx.extracurricularMember.deleteMany({ where: { ...wholeSchool(auth), extracurricularId: clubId, studentId } });
      if (!count) throw new NotFoundException('Keanggotaan tidak ditemukan.');
      await audit(tx, { ...actor(auth), action: 'extracurricular.leave', targetType: 'student', targetId: studentId });
      return { left: true };
    });
  }

  // Elections -------------------------------------------------------------------

  @Roles(...ADMIN)
  @Post('elections/:id/candidates')
  addCandidate(@Auth() auth: AuthContext, @Param('id', { schema: id }) electionId: string, @Body({ schema: candidateSchema }) body: z.infer<typeof candidateSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const election = await tx.election.findFirst({ where: { ...wholeSchool(auth), id: electionId }, select: { id: true } });
      if (!election) throw new NotFoundException('Pemilihan tidak ditemukan.');
      const created = await tx.candidate.create({ data: { ...body, schoolId: scope.schoolId, electionId }, select: { id: true } });
      await audit(tx, { ...actor(auth), action: 'election.candidate.add', targetType: 'election', targetId: electionId });
      return created;
    });
  }

  @Roles(...ADMIN)
  @Delete('elections/:id/candidates/:candidateId')
  removeCandidate(@Auth() auth: AuthContext, @Param('id', { schema: id }) electionId: string, @Param('candidateId', { schema: id }) candidateId: string) {
    return this.db.run(tenant(auth), async (tx) => {
      const where = { ...wholeSchool(auth), id: candidateId, electionId };
      const candidate = await tx.candidate.findFirst({ where, select: { id: true } });
      if (!candidate) throw new NotFoundException('Kandidat tidak ditemukan.');
      // Checked for the whole election, so the answer says nothing about this candidate's count.
      if (await tx.electionVoter.count({ where: { ...wholeSchool(auth), electionId } })) {
        throw new ConflictException('Pemungutan suara sudah dimulai sehingga kandidat tidak dapat dihapus.');
      }
      await tx.candidate.deleteMany({ where });
      await audit(tx, { ...actor(auth), action: 'election.candidate.remove', targetType: 'election', targetId: electionId });
      return { deleted: true };
    });
  }

  /** Records that the voter has voted and increments a counter; the choice is not linked to the voter. */
  @Roles('STUDENT', 'TEACHER')
  @Post('elections/:id/vote')
  @HttpCode(200)
  async vote(@Auth() auth: AuthContext, @Param('id', { schema: id }) electionId: string, @Body({ schema: voteSchema }) body: z.infer<typeof voteSchema>) {
    const scope = tenant(auth);
    try {
      return await this.db.run(scope, async (tx) => {
        const election = await tx.election.findFirst({ where: { ...wholeSchool(auth), id: electionId } });
        if (!election) throw new NotFoundException('Pemilihan tidak ditemukan.');
        const { today } = await schoolNow(tx, scope.schoolId);
        if (today < election.startDate || today > election.endDate) throw new ForbiddenException('Pemilihan tidak sedang dibuka.');
        await tx.electionVoter.create({ data: { schoolId: scope.schoolId, electionId, userId: auth.userId } });
        const { count } = await tx.candidate.updateMany({
          where: { schoolId: scope.schoolId, electionId, id: body.candidateId }, data: { votes: { increment: 1 } },
        });
        if (!count) throw new NotFoundException('Kandidat tidak ditemukan.');
        await audit(tx, { ...actor(auth), action: 'election.vote', targetType: 'election', targetId: electionId });
        return { voted: true };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Anda sudah memilih.');
      }
      throw error;
    }
  }

  // Counseling: seen only by the student who wrote and by school administrators ----

  @Roles('SCHOOL_ADMIN', 'STUDENT')
  @Get('counseling-tickets')
  tickets(@Auth() auth: AuthContext) {
    return this.db.run(tenant(auth), async (tx) => {
      const admin = roleOf(auth) === 'SCHOOL_ADMIN';
      const rows = await tx.counselingTicket.findMany({
        where: admin ? wholeSchool(auth) : { ...wholeSchool(auth), student: { userId: auth.userId } },
        select: { id: true, topic: true, message: true, reply: true, createdAt: true, repliedAt: true, student: studentName },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      if (admin) await audit(tx, { ...actor(auth), action: 'counseling.read' });
      return rows;
    });
  }

  @Roles('STUDENT')
  @Post('counseling-tickets')
  openTicket(@Auth() auth: AuthContext, @Body({ schema: ticketSchema }) body: z.infer<typeof ticketSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const student = await ownStudent(tx, auth);
      const created = await tx.counselingTicket.create({ data: { ...body, schoolId: scope.schoolId, studentId: student.id }, select: { id: true } });
      await audit(tx, { ...actor(auth), action: 'counseling.create', targetType: 'counseling_ticket', targetId: created.id });
      return created;
    });
  }

  @Roles(...ADMIN)
  @Post('counseling-tickets/:id/reply')
  @HttpCode(200)
  reply(@Auth() auth: AuthContext, @Param('id', { schema: id }) ticketId: string, @Body({ schema: replySchema }) body: z.infer<typeof replySchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      await tx.counselingTicket.update({
        where: { schoolId_id: { schoolId: scope.schoolId, id: ticketId } }, data: { reply: body.reply, repliedAt: new Date() },
      });
      await audit(tx, { ...actor(auth), action: 'counseling.reply', targetType: 'counseling_ticket', targetId: ticketId });
      return { replied: true };
    });
  }

  // Bills: bookkeeping only, no money moves through the app -------------------------

  @Roles('SCHOOL_ADMIN', 'STUDENT', 'GUARDIAN')
  @Get('bills')
  bills(@Auth() auth: AuthContext, @Query({ schema: listBillsSchema }) query: z.infer<typeof listBillsSchema>) {
    return this.db.run(tenant(auth), async (tx) => {
      const rows = await tx.bill.findMany({
        where: { ...wholeSchool(auth), status: query.status, student: studentsVisibleTo(auth) },
        select: {
          id: true, title: true, amount: true, dueDate: true, status: true, paidAt: true, paidNote: true, student: studentName,
          confirmations: {
            select: { id: true, status: true, note: true, reviewNote: true, fileId: true, createdAt: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { id: 'asc' }],
        take: 200,
      });
      return rows.map(({ dueDate, confirmations, ...bill }) => ({ ...bill, dueDate: day(dueDate), confirmation: confirmations[0] ?? null }));
    });
  }

  @Roles(...ADMIN)
  @Post('bills')
  createBills(@Auth() auth: AuthContext, @Body({ schema: billSchema }) body: z.infer<typeof billSchema>) {
    const scope = tenant(auth);
    const { studentId, classId, dueDate, ...data } = body;
    return this.db.run(scope, async (tx) => {
      const targets = await tx.student.findMany({
        where: studentId ? { ...wholeSchool(auth), id: studentId } : { ...wholeSchool(auth), status: 'ACTIVE', classes: { some: { classId, endDate: null } } },
        select: { id: true },
      });
      if (!targets.length) throw new NotFoundException('Tidak ada siswa untuk ditagih.');
      await tx.bill.createMany({
        data: targets.map((student) => ({ ...data, dueDate: new Date(dueDate), schoolId: scope.schoolId, studentId: student.id })),
      });
      await audit(tx, { ...actor(auth), action: 'bill.create', targetType: studentId ? 'student' : 'class', targetId: studentId ?? classId });
      return { created: targets.length };
    });
  }

  @Roles(...ADMIN)
  @Post('bills/:id/pay')
  @HttpCode(200)
  pay(@Auth() auth: AuthContext, @Param('id', { schema: id }) billId: string, @Body({ schema: paySchema }) body: z.infer<typeof paySchema>) {
    return this.mark(auth, billId, 'UNPAID', { status: 'PAID', paidAt: new Date(), paidNote: body.note ?? null }, 'bill.pay');
  }

  /** Corrects a bill that was marked paid by mistake. */
  @Roles(...ADMIN)
  @Post('bills/:id/unpay')
  @HttpCode(200)
  unpay(@Auth() auth: AuthContext, @Param('id', { schema: id }) billId: string) {
    return this.mark(auth, billId, 'PAID', { status: 'UNPAID', paidAt: null, paidNote: null }, 'bill.unpay');
  }

  @Roles(...ADMIN)
  @Delete('bills/:id')
  removeBill(@Auth() auth: AuthContext, @Param('id', { schema: id }) billId: string) {
    return this.db.run(tenant(auth), async (tx) => {
      // Proof a family has sent is a record worth keeping.
      if (await tx.paymentConfirmation.count({ where: { ...wholeSchool(auth), billId } })) {
        throw new ConflictException('Tagihan yang sudah punya bukti pembayaran tidak dapat dihapus.');
      }
      const { count } = await tx.bill.deleteMany({ where: { ...wholeSchool(auth), id: billId, status: 'UNPAID' } });
      if (!count) throw new NotFoundException('Tagihan belum lunas dengan ID ini tidak ditemukan.');
      await audit(tx, { ...actor(auth), action: 'bill.delete', targetType: 'bill', targetId: billId });
      return { deleted: true };
    });
  }

  private mark(auth: AuthContext, billId: string, from: 'PAID' | 'UNPAID', data: Prisma.BillUpdateManyMutationInput, action: string) {
    return this.db.run(tenant(auth), async (tx) => {
      const { count } = await tx.bill.updateMany({ where: { ...wholeSchool(auth), id: billId, status: from }, data });
      if (!count) throw new NotFoundException('Tagihan tidak ditemukan atau statusnya sudah berubah.');
      // Marking a bill paid by hand also settles a proof that was still waiting.
      if (data.status === 'PAID') {
        await tx.paymentConfirmation.updateMany({
          where: { ...wholeSchool(auth), billId, status: 'PENDING' }, data: { status: 'APPROVED', reviewedAt: new Date() },
        });
      }
      await audit(tx, { ...actor(auth), action, targetType: 'bill', targetId: billId });
      return { updated: true };
    });
  }

  // Admission and promotion --------------------------------------------------------

  @Roles(...ADMIN)
  @Post('applicants/:id/accept')
  accept(@Auth() auth: AuthContext, @Param('id', { schema: id }) applicantId: string, @Body({ schema: acceptSchema }) body: z.infer<typeof acceptSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const applicant = await tx.applicant.findFirst({ where: { ...wholeSchool(auth), id: applicantId, status: { not: 'ACCEPTED' } } });
      if (!applicant) throw new NotFoundException('Pendaftar tidak ditemukan atau sudah diterima.');
      const student = await tx.student.create({
        data: { schoolId: scope.schoolId, studentNumber: body.studentNumber, fullName: applicant.fullName, birthDate: applicant.birthDate },
        select: { id: true },
      });
      await tx.applicant.update({
        where: { schoolId_id: { schoolId: scope.schoolId, id: applicantId } }, data: { status: 'ACCEPTED', studentId: student.id },
      });
      await audit(tx, { ...actor(auth), action: 'applicant.accept', targetType: 'student', targetId: student.id });
      return { studentId: student.id };
    });
  }

  @Roles(...ADMIN)
  @Get('classes/:id/history')
  history(@Auth() auth: AuthContext, @Param('id', { schema: id }) classId: string) {
    return this.db.run(tenant(auth), async (tx) => {
      const rows = await tx.classStudent.findMany({
        where: { ...wholeSchool(auth), classId },
        select: { startDate: true, endDate: true, studentId: true, student: { select: { fullName: true, studentNumber: true, status: true, classes: { where: { endDate: null }, select: { schoolClass: { select: { name: true } } } } } } },
        orderBy: { student: { fullName: 'asc' } },
      });
      return rows.map(({ student: { classes, ...student }, startDate, endDate, studentId }) => ({
        studentId, ...student, startDate: day(startDate), endDate: endDate ? day(endDate) : null, currentClass: classes[0]?.schoolClass.name ?? null,
      }));
    });
  }

  /** Moves the chosen students to another class, or marks them as graduated when no target is given. */
  @Roles(...ADMIN)
  @Post('classes/:id/promote')
  @HttpCode(200)
  promote(@Auth() auth: AuthContext, @Param('id', { schema: id }) classId: string, @Body({ schema: promoteSchema }) body: z.infer<typeof promoteSchema>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      if (body.targetClassId === classId) throw new BadRequestException('Kelas tujuan harus berbeda.');
      if (body.targetClassId) {
        const target = await tx.schoolClass.findFirst({ where: { schoolId, id: body.targetClassId }, select: { id: true } });
        if (!target) throw new NotFoundException('Kelas tujuan tidak ditemukan.');
      }
      const current = await tx.classStudent.findMany({ where: { schoolId, classId, endDate: null, studentId: { in: body.studentIds } } });
      if (current.length !== new Set(body.studentIds).size) throw new NotFoundException('Ada siswa yang tidak aktif di kelas asal.');
      const { today } = await schoolNow(tx, schoolId);
      await tx.classStudent.updateMany({ where: { schoolId, id: { in: current.map((row) => row.id) } }, data: { endDate: today } });
      if (body.targetClassId) {
        await tx.classStudent.createMany({ data: current.map((row) => ({ schoolId, classId: body.targetClassId!, studentId: row.studentId, startDate: today })) });
      } else {
        await tx.student.updateMany({ where: { schoolId, id: { in: body.studentIds } }, data: { status: 'GRADUATED' } });
      }
      await audit(tx, { ...actor(auth), action: body.targetClassId ? 'class.promote' : 'class.graduate', targetType: 'class', targetId: classId });
      return { moved: current.length };
    });
  }

  // Exam cards ----------------------------------------------------------------------

  @Roles(...ADMIN)
  @Put('settings/exam-card')
  saveCardSettings(@Auth() auth: AuthContext, @Body({ schema: cardSettingSchema }) body: z.infer<typeof cardSettingSchema>) {
    const scope = tenant(auth);
    const data = { examCardTitle: body.examCardTitle ?? null, examCardNote: body.examCardNote ?? null, examCardSigner: body.examCardSigner ?? null };
    return this.db.run(scope, async (tx) => {
      await tx.schoolSetting.upsert({ where: { schoolId: scope.schoolId }, create: { schoolId: scope.schoolId, ...data }, update: data });
      await audit(tx, { ...actor(auth), action: 'settings.exam_card', targetType: 'school', targetId: scope.schoolId });
      return data;
    });
  }

  /** Cards never carry the exam token; that is handed out in the exam room. */
  @Roles('SCHOOL_ADMIN', 'STUDENT', 'GUARDIAN')
  @Get('exam-cards')
  examCards(@Auth() auth: AuthContext, @Query({ schema: cardQuerySchema }) query: z.infer<typeof cardQuerySchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const settings = await tx.schoolSetting.findUnique({
        where: { schoolId: scope.schoolId }, select: { examCardTitle: true, examCardNote: true, examCardSigner: true },
      });
      const admin = roleOf(auth) === 'SCHOOL_ADMIN';
      const { today } = await schoolNow(tx, scope.schoolId);
      const students =
        admin && !query.classId
          ? []
          : await tx.student.findMany({
              where: { AND: [studentsVisibleTo(auth), { classes: { some: { endDate: null, classId: admin ? query.classId : undefined } } }] },
              select: {
                id: true, fullName: true, studentNumber: true,
                classes: {
                  where: { endDate: null },
                  select: {
                    schoolClass: {
                      select: {
                        name: true,
                        exams: {
                          where: { date: { gte: today } },
                          select: { title: true, date: true, startTime: true, endTime: true, subject: { select: { name: true } } },
                          orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
                        },
                      },
                    },
                  },
                },
              },
              orderBy: { fullName: 'asc' },
              take: 200,
            });
      return {
        settings: settings ?? { examCardTitle: null, examCardNote: null, examCardSigner: null },
        cards: students.map(({ classes, ...student }) => ({
          ...student,
          className: classes[0].schoolClass.name,
          exams: classes[0].schoolClass.exams.map(({ date: when, subject, ...exam }) => ({ ...exam, date: day(when), subject: subject.name })),
        })),
      };
    });
  }
}
