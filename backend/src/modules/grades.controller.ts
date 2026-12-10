// Grades per student, subject, academic year, semester and component; the leger is a view over them.
import { Body, Controller, Get, NotFoundException, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { id } from '../common/schemas.js';
import { Db } from '../database/db.js';
import { studentsVisibleTo } from '../students/students.service.js';
import { gradingRules, mean, type Scores, withAverage } from './grading.js';
import { assertTeaches, classesOf, roleOf, STAFF, wholeSchool } from './scopes.js';

const component = z.enum(['ASSIGNMENT', 'DAILY', 'MIDTERM', 'FINAL']);
const legerSchema = z.strictObject({ classId: id, semester: z.coerce.number().int().min(1).max(2) });
const gradeSchema = z.strictObject({
  classId: id,
  studentId: id,
  subjectId: id,
  semester: z.number().int().min(1).max(2),
  component,
  score: z.number().int().min(0).max(100),
});

@Controller('grades')
export class GradesController {
  constructor(private readonly db: Db) {}

  @Roles(...STAFF)
  @Get('leger')
  leger(@Auth() auth: AuthContext, @Query({ schema: legerSchema }) query: z.infer<typeof legerSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const target = await tx.schoolClass.findFirst({
        where: { AND: [classesOf(auth), { id: query.classId }] },
        select: { name: true, academicYearId: true, academicYear: { select: { name: true } }, homeroomTeacher: { select: { userId: true } } },
      });
      if (!target) throw new NotFoundException('Kelas tidak ditemukan.');
      // A homeroom teacher sees the whole leger; other teachers only the subjects they teach there.
      const all = roleOf(auth) === 'SCHOOL_ADMIN' || target.homeroomTeacher?.userId === auth.userId;
      const subjects = await tx.subject.findMany({
        where: { ...wholeSchool(auth), lessons: { some: { classId: query.classId, ...(all ? {} : { teacher: { userId: auth.userId } }) } } },
        select: { id: true, code: true, name: true },
        orderBy: { name: 'asc' },
      });
      const enrolled = await tx.classStudent.findMany({
        where: { schoolId: scope.schoolId, classId: query.classId },
        select: { endDate: true, student: { select: { id: true, fullName: true, studentNumber: true } } },
        orderBy: { student: { fullName: 'asc' } },
      });
      const students = [...new Map(enrolled.map((row) => [row.student.id, { ...row.student, active: row.endDate === null }])).values()];
      const grades = await tx.grade.findMany({
        where: {
          schoolId: scope.schoolId,
          academicYearId: target.academicYearId,
          semester: query.semester,
          studentId: { in: students.map((student) => student.id) },
          subjectId: { in: subjects.map((subject) => subject.id) },
        },
      });
      const { weights } = await gradingRules(tx, scope.schoolId);
      const rows = students.map((student) => {
        const bySubject: Record<string, ReturnType<typeof withAverage>> = {};
        for (const subject of subjects) {
          const own = grades.filter((grade) => grade.studentId === student.id && grade.subjectId === subject.id);
          bySubject[subject.id] = withAverage(Object.fromEntries(own.map((grade) => [grade.component, grade.score])), weights);
        }
        const overall = mean(Object.values(bySubject).flatMap((entry) => (entry.average === null ? [] : [entry.average])));
        return { ...student, subjects: bySubject, average: overall };
      });
      return { className: target.name, academicYear: target.academicYear.name, subjects, rows };
    });
  }

  @Roles(...STAFF)
  @Put()
  write(@Auth() auth: AuthContext, @Body({ schema: gradeSchema }) body: z.infer<typeof gradeSchema>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    const { classId, score, ...key } = body;
    return this.db.run(scope, async (tx) => {
      const enrolment = await tx.classStudent.findFirst({
        where: { schoolId, classId, studentId: key.studentId, schoolClass: classesOf(auth) },
        select: { schoolClass: { select: { academicYearId: true } } },
      });
      if (!enrolment) throw new NotFoundException('Siswa tidak ditemukan di kelas ini.');
      await assertTeaches(tx, auth, key.subjectId, classId);
      const unique = { schoolId, ...key, academicYearId: enrolment.schoolClass.academicYearId };
      await tx.grade.upsert({
        where: { schoolId_studentId_subjectId_academicYearId_semester_component: unique },
        create: { ...unique, score },
        update: { score },
      });
      await audit(tx, { ...actor(auth), action: 'grade.write', targetType: 'student', targetId: key.studentId });
      return { saved: true };
    });
  }

  @Roles('STUDENT', 'GUARDIAN')
  @Get('mine')
  mine(@Auth() auth: AuthContext) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const students = await tx.student.findMany({
        where: studentsVisibleTo(auth),
        select: {
          id: true,
          fullName: true,
          grades: {
            select: { semester: true, component: true, score: true, subject: { select: { name: true } }, academicYear: { select: { name: true } } },
            orderBy: [{ semester: 'asc' }],
          },
        },
        orderBy: { fullName: 'asc' },
      });
      const { weights } = await gradingRules(tx, scope.schoolId);
      return students.map(({ grades, ...student }) => {
        const groups = new Map<string, { academicYear: string; semester: number; subject: string; scores: Scores }>();
        for (const grade of grades) {
          const groupKey = `${grade.academicYear.name}|${grade.semester}|${grade.subject.name}`;
          const group = groups.get(groupKey) ?? { academicYear: grade.academicYear.name, semester: grade.semester, subject: grade.subject.name, scores: {} };
          group.scores[grade.component] = grade.score;
          groups.set(groupKey, group);
        }
        const entries = [...groups.entries()]
          .sort(([a], [b]) => b.localeCompare(a))
          .map(([, { scores, ...group }]) => ({ ...group, ...withAverage(scores, weights) }));
        return { ...student, entries };
      });
    });
  }
}
