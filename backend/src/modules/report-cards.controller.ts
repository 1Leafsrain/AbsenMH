// Report cards (rapor): assembled on request from grades, the homeroom note, achievements and activities.
import { Body, Controller, Get, NotFoundException, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { day } from '../common/school-time.js';
import { id, text } from '../common/schemas.js';
import { Db, type Tx } from '../database/db.js';
import { studentsVisibleTo } from '../students/students.service.js';
import { count } from './attendance.js';
import { gradingRules, mean, predicate, type Scores, withAverage } from './grading.js';
import { EVERYONE, roleOf, STAFF } from './scopes.js';

const semester = z.coerce.number().int().min(1).max(2);
const querySchema = z.strictObject({ studentId: id, academicYearId: id, semester });
const noteSchema = z.strictObject({ studentId: id, academicYearId: id, semester, note: text(2000) });

/** The student, if the caller may see them, with the class they were in during that year. */
async function placement(tx: Tx, auth: AuthContext, studentId: string, academicYearId: string) {
  const { schoolId } = tenant(auth);
  const student = await tx.student.findFirst({
    where: { AND: [studentsVisibleTo(auth), { id: studentId }] },
    select: { id: true, fullName: true, studentNumber: true, photoFileId: true },
  });
  const year = await tx.academicYear.findFirst({ where: { schoolId, id: academicYearId } });
  if (!student || !year) throw new NotFoundException('Rapor tidak ditemukan.');
  const enrolment = await tx.classStudent.findFirst({
    where: { schoolId, studentId, schoolClass: { academicYearId } },
    orderBy: [{ startDate: 'desc' }, { endDate: { sort: 'desc', nulls: 'first' } }],
    select: {
      classId: true,
      schoolClass: {
        select: { name: true, major: { select: { name: true } }, homeroomTeacher: { select: { fullName: true, userId: true } } },
      },
    },
  });
  const homeroom = enrolment?.schoolClass.homeroomTeacher ?? null;
  const canWriteNote = roleOf(auth) === 'SCHOOL_ADMIN' || (roleOf(auth) === 'TEACHER' && homeroom?.userId === auth.userId);
  return { student, year, enrolment, homeroom, canWriteNote };
}

@Controller('report-cards')
export class ReportCardsController {
  constructor(private readonly db: Db) {}

  @Roles(...EVERYONE)
  @Get('choices')
  choices(@Auth() auth: AuthContext) {
    const { schoolId } = tenant(auth);
    return this.db.run(tenant(auth), async (tx) => ({
      students: await tx.student.findMany({
        where: studentsVisibleTo(auth),
        select: { id: true, fullName: true, studentNumber: true },
        orderBy: { fullName: 'asc' },
        take: 2000,
      }),
      academicYears: await tx.academicYear.findMany({
        where: { schoolId }, select: { id: true, name: true, isActive: true }, orderBy: { startDate: 'desc' },
      }),
    }));
  }

  @Roles(...EVERYONE)
  @Get()
  card(@Auth() auth: AuthContext, @Query({ schema: querySchema }) query: z.infer<typeof querySchema>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const { student, year, enrolment, homeroom, canWriteNote } = await placement(tx, auth, query.studentId, query.academicYearId);
      const rules = await gradingRules(tx, schoolId);
      const grades = await tx.grade.findMany({
        where: { schoolId, studentId: student.id, academicYearId: year.id, semester: query.semester },
        select: { component: true, score: true, subject: { select: { name: true } } },
        orderBy: { subject: { name: 'asc' } },
      });
      const bySubject = new Map<string, Scores>();
      for (const grade of grades) bySubject.set(grade.subject.name, { ...bySubject.get(grade.subject.name), [grade.component]: grade.score });
      const subjects = [...bySubject].map(([subject, scores]) => {
        const row = withAverage(scores, rules.weights);
        return {
          subject,
          ...row,
          predicate: row.average === null ? null : predicate(row.average),
          passed: row.average === null ? null : row.average >= rules.passingScore,
        };
      });
      const note = await tx.reportNote.findUnique({
        where: { schoolId_studentId_academicYearId_semester: { schoolId, studentId: student.id, academicYearId: year.id, semester: query.semester } },
        select: { note: true },
      });
      const achievements = await tx.achievement.findMany({
        where: { schoolId, studentId: student.id, date: { gte: year.startDate, lte: year.endDate } },
        select: { title: true, level: true, date: true },
        orderBy: { date: 'asc' },
      });
      const activities = await tx.extracurricularMember.findMany({
        where: { schoolId, studentId: student.id }, select: { extracurricular: { select: { name: true } } },
      });
      const school = await tx.school.findUniqueOrThrow({ where: { id: schoolId }, select: { name: true, address: true } });
      // Daily roll call only, within the semester. Without the semester 2 start date the split is unknown.
      const split = year.secondSemesterStart;
      const range = split
        ? query.semester === 1
          ? { gte: year.startDate, lt: split }
          : { gte: split, lte: year.endDate }
        : null;
      const marks = range ? await tx.attendanceMark.findMany({ where: { schoolId, studentId: student.id, subjectId: null, date: range }, select: { status: true } }) : [];
      const attendance = range ? { ...count(marks) } : null;
      await audit(tx, { ...actor(auth), action: 'report_card.read', targetType: 'student', targetId: student.id });
      return {
        school,
        student,
        academicYear: year.name,
        semester: query.semester,
        className: enrolment?.schoolClass.name ?? null,
        major: enrolment?.schoolClass.major?.name ?? null,
        homeroomTeacher: homeroom?.fullName ?? null,
        signer: rules.reportSigner,
        passingScore: rules.passingScore,
        weights: rules.weights,
        subjects,
        average: mean(subjects.flatMap((row) => (row.average === null ? [] : [row.average]))),
        note: note?.note ?? null,
        achievements: achievements.map((row) => ({ ...row, date: day(row.date) })),
        activities: activities.map((row) => row.extracurricular.name),
        attendance,
        canWriteNote,
      };
    });
  }

  @Roles(...STAFF)
  @Put('note')
  saveNote(@Auth() auth: AuthContext, @Body({ schema: noteSchema }) body: z.infer<typeof noteSchema>) {
    const scope = tenant(auth);
    const { note, ...key } = body;
    return this.db.run(scope, async (tx) => {
      const { canWriteNote, enrolment } = await placement(tx, auth, key.studentId, key.academicYearId);
      if (!canWriteNote || !enrolment) throw new NotFoundException('Rapor tidak ditemukan.');
      const unique = { schoolId: scope.schoolId, ...key };
      await tx.reportNote.upsert({
        where: { schoolId_studentId_academicYearId_semester: unique }, create: { ...unique, note }, update: { note },
      });
      await audit(tx, { ...actor(auth), action: 'report_card.note', targetType: 'student', targetId: key.studentId });
      return { saved: true };
    });
  }
}
