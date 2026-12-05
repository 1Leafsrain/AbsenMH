// Handing in assignments: a student writes or uploads, may replace it until it is graded; the author of the
// assignment (or an administrator) gives the score.
import { Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { day, localDay } from '../common/school-time.js';
import { id, text } from '../common/schemas.js';
import { Db, type Tx } from '../database/db.js';
import { claimFile, fileInfo, releaseFiles } from '../files/files.js';
import { studentsVisibleTo } from '../students/students.service.js';
import { ownStudent, roleOf, STAFF, wholeSchool } from './scopes.js';

const submitSchema = z
  .strictObject({ text: text(10_000).optional(), fileId: id.optional() })
  .refine((value) => value.text || value.fileId, { message: 'Tulis jawaban atau unggah berkas.' });
const gradeSchema = z.strictObject({ score: z.number().int().min(0).max(100), feedback: text(2000).optional() });

const view = {
  id: true,
  text: true,
  fileId: true,
  file: fileInfo,
  submittedAt: true,
  score: true,
  feedback: true,
} as const;

const managed = (auth: AuthContext) => ({
  ...wholeSchool(auth),
  kind: 'ASSIGNMENT' as const,
  ...(roleOf(auth) === 'TEACHER' ? { authorUserId: auth.userId } : {}),
});

async function lateCheck(tx: Tx, schoolId: string) {
  const { timezone } = await tx.school.findUniqueOrThrow({ where: { id: schoolId }, select: { timezone: true } });
  return (submittedAt: Date, dueDate: Date | null) => !!dueDate && localDay(submittedAt, timezone) > day(dueDate);
}

@Controller()
export class SubmissionsController {
  constructor(private readonly db: Db) {}

  /** What a student, or a guardian's children, have handed in. */
  @Roles('STUDENT', 'GUARDIAN')
  @Get('submissions')
  mine(@Auth() auth: AuthContext) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const isLate = await lateCheck(tx, scope.schoolId);
      const rows = await tx.submission.findMany({
        where: { ...wholeSchool(auth), student: studentsVisibleTo(auth) },
        select: {
          ...view,
          materialId: true,
          student: { select: { fullName: true } },
          material: { select: { title: true, dueDate: true, subject: { select: { name: true } } } },
        },
        orderBy: { submittedAt: 'desc' },
        take: 200,
      });
      return rows.map(({ material, student, ...row }) => ({
        ...row,
        studentName: student.fullName,
        title: material.title,
        subject: material.subject.name,
        late: isLate(row.submittedAt, material.dueDate),
      }));
    });
  }

  @Roles('STUDENT')
  @Put('materials/:id/submission')
  submit(@Auth() auth: AuthContext, @Param('id', { schema: id }) materialId: string, @Body({ schema: submitSchema }) body: z.infer<typeof submitSchema>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const student = await ownStudent(tx, auth);
      const assignment = student.classId
        ? await tx.material.findFirst({ where: { schoolId, id: materialId, kind: 'ASSIGNMENT', classId: student.classId }, select: { id: true } })
        : null;
      if (!assignment) throw new NotFoundException('Tugas tidak ditemukan.');
      const key = { schoolId_materialId_studentId: { schoolId, materialId, studentId: student.id } };
      const before = await tx.submission.findUnique({ where: key, select: { fileId: true, gradedAt: true } });
      if (before?.gradedAt) throw new ConflictException('Tugas yang sudah dinilai tidak dapat diganti.');
      await claimFile(tx, auth, body.fileId, 'SUBMISSION', { current: before?.fileId });
      const data = { text: body.text ?? null, fileId: body.fileId ?? null, submittedAt: new Date() };
      const saved = await tx.submission.upsert({
        where: key, create: { schoolId, materialId, studentId: student.id, ...data }, update: data, select: view,
      });
      if (before && before.fileId !== data.fileId) await releaseFiles(tx, auth, [before.fileId]);
      await audit(tx, { ...actor(auth), action: 'submission.send', targetType: 'material', targetId: materialId });
      return saved;
    });
  }

  @Roles(...STAFF)
  @Get('materials/:id/submissions')
  list(@Auth() auth: AuthContext, @Param('id', { schema: id }) materialId: string) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const assignment = await tx.material.findFirst({
        where: { ...managed(auth), id: materialId }, select: { title: true, dueDate: true, classId: true },
      });
      if (!assignment) throw new NotFoundException('Tugas tidak ditemukan.');
      const isLate = await lateCheck(tx, schoolId);
      const person = { select: { fullName: true, studentNumber: true } };
      const submissions = await tx.submission.findMany({ where: { schoolId, materialId }, select: { ...view, studentId: true, student: person } });
      const enrolled = await tx.classStudent.findMany({
        where: { schoolId, classId: assignment.classId!, endDate: null, studentId: { notIn: submissions.map((row) => row.studentId) } },
        select: { studentId: true, student: person },
      });
      const rows = [
        ...submissions.map(({ student, studentId, ...submission }) => ({
          studentId, ...student, submission: { ...submission, late: isLate(submission.submittedAt, assignment.dueDate) },
        })),
        ...enrolled.map(({ student, studentId }) => ({ studentId, ...student, submission: null })),
      ].sort((a, b) => a.fullName.localeCompare(b.fullName));
      return { title: assignment.title, dueDate: assignment.dueDate ? day(assignment.dueDate) : null, rows };
    });
  }

  @Roles(...STAFF)
  @Post('submissions/:id/grade')
  @HttpCode(200)
  grade(@Auth() auth: AuthContext, @Param('id', { schema: id }) submissionId: string, @Body({ schema: gradeSchema }) body: z.infer<typeof gradeSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const { count } = await tx.submission.updateMany({
        where: { ...wholeSchool(auth), id: submissionId, material: managed(auth) },
        data: { score: body.score, feedback: body.feedback ?? null, gradedAt: new Date(), gradedByUserId: auth.userId },
      });
      if (!count) throw new NotFoundException('Pengumpulan tidak ditemukan.');
      await audit(tx, { ...actor(auth), action: 'submission.grade', targetType: 'submission', targetId: submissionId });
      return { saved: true };
    });
  }
}
