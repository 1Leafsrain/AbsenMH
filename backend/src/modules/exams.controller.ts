// Exams: staff compose them from the question bank; a student opens one with the room token inside its time
// window, the draft is saved while working, and it is submitted once. Answer keys never leave the server
// for students. Choice questions are marked by the server, essays by the exam's author.
import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Post, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { day, schoolNow } from '../common/school-time.js';
import { date, id, text } from '../common/schemas.js';
import { perSession } from '../common/throttle.js';
import { Db, type Tx } from '../database/db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { mean } from './grading.js';
import { time } from './resources.js';
import { assertTeaches, ownStudent, roleOf, STAFF, wholeSchool } from './scopes.js';

const examSchema = z
  .strictObject({
    title: text(150),
    kind: z.enum(['DAILY', 'MIDTERM', 'FINAL']),
    semester: z.number().int().min(1).max(2),
    subjectId: id,
    classId: id,
    date,
    startTime: time,
    endTime: time,
    questionIds: z.array(id).min(1).max(100).refine((list) => new Set(list).size === list.length, 'Soal tidak boleh berulang.'),
  })
  .refine((exam) => exam.endTime > exam.startTime, { message: 'Jam selesai harus setelah jam mulai.' });
const openSchema = z.strictObject({ token: z.string().trim().toUpperCase().pipe(z.string().max(12)) });
const answers = z.record(id, z.string().max(5000));
const submitSchema = openSchema.extend({ answers });
const saveSchema = submitSchema.extend({ leaves: z.number().int().min(0).max(100).default(0) });
const essayScoreSchema = z.strictObject({ attemptId: id, questionId: id, score: z.number().int().min(0).max(100) });
const toGradesSchema = z.strictObject({ overwrite: z.boolean().default(false) });
type ExamInput = z.infer<typeof examSchema>;

/** Minutes after the end time in which a submission is still accepted, for slow connections. */
const GRACE_MINUTES = 5;
const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newExamToken = () => Array.from({ length: 6 }, () => TOKEN_ALPHABET[randomInt(TOKEN_ALPHABET.length)]).join('');
const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));

const listView = {
  id: true,
  title: true,
  kind: true,
  semester: true,
  date: true,
  startTime: true,
  endTime: true,
  token: true,
  subjectId: true,
  classId: true,
  subject: { select: { name: true } },
  schoolClass: { select: { name: true } },
  _count: { select: { questions: true, attempts: true } },
} as const;

const marked = {
  score: true,
  correct: true,
  total: true,
  essayCount: true,
  essayScores: { select: { questionId: true, score: true } },
} satisfies Prisma.ExamAttemptSelect;

/** The score including essays; empty while an answered essay still waits for its mark. */
function outcome({ score, correct, total, essayCount, essayScores }: Prisma.ExamAttemptGetPayload<{ select: typeof marked }>) {
  const waiting = essayCount - essayScores.length;
  const essays = essayScores.reduce((sum, row) => sum + row.score, 0);
  const final = essayCount === 0 ? score : waiting > 0 ? null : Math.round((correct * 100 + essays) / total);
  return { score: final, correct, total, essaysWaiting: waiting };
}

type Sheet = { question: { id: string; kind: 'CHOICE' | 'ESSAY'; answer: string | null } }[];

/** Keeps only answers that belong to the exam and marks the choice questions. */
function mark(questions: Sheet, given: Record<string, string>) {
  const kept: Record<string, string> = {};
  let correct = 0;
  let essayCount = 0;
  for (const { question } of questions) {
    const answer = given[question.id]?.trim();
    if (!answer) continue;
    if (question.kind === 'ESSAY') essayCount += 1;
    else if (!['A', 'B', 'C', 'D'].includes(answer)) continue;
    else if (answer === question.answer) correct += 1;
    kept[question.id] = answer;
  }
  const total = questions.length;
  return { answers: kept, correct, total, essayCount, score: Math.round((correct / total) * 100) };
}

const authored = (auth: AuthContext) => (roleOf(auth) === 'TEACHER' ? { ...wholeSchool(auth), authorUserId: auth.userId } : wholeSchool(auth));
const paper = { questions: { orderBy: { position: 'asc' }, include: { question: true } } } satisfies Prisma.ExamInclude;
const person = { select: { fullName: true, studentNumber: true } } as const;

type Now = Awaited<ReturnType<typeof schoolNow>>;
const overAt = (now: Now, exam: { date: Date; endTime: string }) =>
  day(now.today) > day(exam.date) || (day(now.today) === day(exam.date) && minutes(now.time) > minutes(exam.endTime) + GRACE_MINUTES);

/** True once the window and its grace period are over. */
async function isOver(tx: Tx, exam: { schoolId: string; date: Date; endTime: string }) {
  return overAt(await schoolNow(tx, exam.schoolId), exam);
}

@Controller('exams')
export class ExamsController {
  constructor(private readonly db: Db) {}

  @Roles('SCHOOL_ADMIN', 'TEACHER', 'STUDENT')
  @Get()
  list(@Auth() auth: AuthContext) {
    return this.db.run(tenant(auth), async (tx) => {
      if (roleOf(auth) === 'STUDENT') {
        const student = await ownStudent(tx, auth);
        if (!student.classId) return [];
        const rows = await tx.exam.findMany({
          where: { ...wholeSchool(auth), classId: student.classId },
          select: { ...listView, attempts: { where: { studentId: student.id }, select: marked } },
          orderBy: [{ date: 'desc' }, { startTime: 'asc' }],
          take: 100,
        });
        return rows.map(({ token: _token, _count, attempts, date: when, ...exam }) => ({
          ...exam, date: day(when), questionCount: _count.questions, result: attempts[0] ? outcome(attempts[0]) : null,
        }));
      }
      const rows = await tx.exam.findMany({
        where: authored(auth), select: listView, orderBy: [{ date: 'desc' }, { startTime: 'asc' }], take: 100,
      });
      return rows.map(({ _count, date: when, ...exam }) => ({
        ...exam, date: day(when), questionCount: _count.questions, attemptCount: _count.attempts,
      }));
    });
  }

  @Roles(...STAFF)
  @Post()
  create(@Auth() auth: AuthContext, @Body({ schema: examSchema }) body: ExamInput) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      await this.check(tx, auth, body);
      const { questionIds, date: when, ...data } = body;
      const exam = await tx.exam.create({
        data: { ...data, date: new Date(when), schoolId: scope.schoolId, authorUserId: auth.userId, token: newExamToken() },
        select: { id: true, token: true },
      });
      await this.attach(tx, scope.schoolId, exam.id, questionIds);
      await audit(tx, { ...actor(auth), action: 'exam.create', targetType: 'exam', targetId: exam.id });
      return exam;
    });
  }

  @Roles(...STAFF)
  @Get(':id')
  detail(@Auth() auth: AuthContext, @Param('id', { schema: id }) examId: string) {
    return this.db.run(tenant(auth), async (tx) => {
      const exam = await tx.exam.findFirst({
        where: { ...authored(auth), id: examId },
        select: { id: true, title: true, kind: true, semester: true, subjectId: true, classId: true, date: true, startTime: true, endTime: true, questions: { orderBy: { position: 'asc' }, select: { questionId: true } } },
      });
      if (!exam) throw new NotFoundException('Ujian tidak ditemukan.');
      const { questions, date: when, ...rest } = exam;
      return { ...rest, date: day(when), questionIds: questions.map((row) => row.questionId) };
    });
  }

  @Roles(...STAFF)
  @Put(':id')
  replace(@Auth() auth: AuthContext, @Param('id', { schema: id }) examId: string, @Body({ schema: examSchema }) body: ExamInput) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      await this.mustBeUntouched(tx, auth, examId);
      await this.check(tx, auth, body);
      const { questionIds, date: when, ...data } = body;
      await tx.exam.update({ where: { schoolId_id: { schoolId: scope.schoolId, id: examId } }, data: { ...data, date: new Date(when) } });
      await tx.examQuestion.deleteMany({ where: { schoolId: scope.schoolId, examId } });
      await this.attach(tx, scope.schoolId, examId, questionIds);
      await audit(tx, { ...actor(auth), action: 'exam.update', targetType: 'exam', targetId: examId });
      return { id: examId };
    });
  }

  @Roles(...STAFF)
  @Delete(':id')
  remove(@Auth() auth: AuthContext, @Param('id', { schema: id }) examId: string) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      await this.mustBeUntouched(tx, auth, examId);
      await tx.exam.deleteMany({ where: { schoolId: scope.schoolId, id: examId } });
      await audit(tx, { ...actor(auth), action: 'exam.delete', targetType: 'exam', targetId: examId });
      return { deleted: true };
    });
  }

  @Roles(...STAFF)
  @Get(':id/results')
  results(@Auth() auth: AuthContext, @Param('id', { schema: id }) examId: string) {
    return this.db.run(tenant(auth), async (tx) => {
      const { title, rows } = await this.roster(tx, auth, examId);
      return {
        title,
        rows: rows.map(({ attempt, session: _session, ...student }) => ({
          ...student,
          ...(attempt ? { ...outcome(attempt), collected: attempt.collected } : { score: null, correct: null, total: null }),
          submitted: !!attempt,
        })),
      };
    });
  }

  /** What each student of the class is doing: for the supervisor during the exam. */
  @Roles(...STAFF)
  @Get(':id/monitor')
  monitor(@Auth() auth: AuthContext, @Param('id', { schema: id }) examId: string) {
    return this.db.run(tenant(auth), async (tx) => {
      const { title, rows, total, exam } = await this.roster(tx, auth, examId);
      return {
        title,
        total,
        over: await isOver(tx, exam),
        rows: rows.map(({ attempt, session, ...student }) => ({
          ...student,
          status: attempt ? 'SUBMITTED' : session ? 'WORKING' : 'NOT_STARTED',
          answered: Object.keys((attempt?.answers ?? session?.draft ?? {}) as object).length,
          leaveCount: session?.leaveCount ?? 0,
          lastSeenAt: session?.lastSeenAt ?? null,
          collected: attempt?.collected ?? false,
        })),
      };
    });
  }

  /** After the exam is over, turns the saved drafts of students who never submitted into submissions. */
  @Roles(...STAFF)
  @Post(':id/collect')
  @HttpCode(200)
  collect(@Auth() auth: AuthContext, @Param('id', { schema: id }) examId: string) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const exam = await tx.exam.findFirst({ where: { ...authored(auth), id: examId }, include: paper });
      if (!exam) throw new NotFoundException('Ujian tidak ditemukan.');
      if (!(await isOver(tx, exam))) throw new ConflictException('Jawaban baru dapat dikumpulkan paksa setelah ujian berakhir.');
      const submitted = await tx.examAttempt.findMany({ where: { schoolId, examId }, select: { studentId: true } });
      const sessions = await tx.examSession.findMany({
        where: { schoolId, examId, studentId: { notIn: submitted.map((row) => row.studentId) } },
      });
      const { count } = await tx.examAttempt.createMany({
        data: sessions.map((session) => ({
          schoolId, examId, studentId: session.studentId, collected: true, ...mark(exam.questions, session.draft as Record<string, string>),
        })),
        skipDuplicates: true,
      });
      await audit(tx, { ...actor(auth), action: 'exam.collect', targetType: 'exam', targetId: examId });
      return { collected: count };
    });
  }

  /**
   * Copies the scores into the grade book once the exam is over: a UTS or UAS fills that column of the exam's
   * semester, a daily exam fills the Harian column with the student's average over every daily exam of the
   * subject that semester and year that is over. Students whose essays are not marked yet are skipped, and so
   * are daily exams whose essays still wait. Different grades that already exist are only replaced on request.
   */
  @Roles(...STAFF)
  @Post(':id/to-grades')
  @HttpCode(200)
  toGrades(@Auth() auth: AuthContext, @Param('id', { schema: id }) examId: string, @Body({ schema: toGradesSchema }) body: z.infer<typeof toGradesSchema>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const exam = await tx.exam.findFirst({
        where: { ...authored(auth), id: examId },
        select: {
          schoolId: true, kind: true, semester: true, date: true, endTime: true, subjectId: true, classId: true,
          schoolClass: { select: { academicYearId: true } },
        },
      });
      if (!exam) throw new NotFoundException('Ujian tidak ditemukan.');
      await assertTeaches(tx, auth, exam.subjectId, exam.classId);
      const now = await schoolNow(tx, schoolId);
      if (!overAt(now, exam)) throw new ConflictException('Hasil baru dapat dimasukkan ke nilai setelah ujian berakhir.');
      const academicYearId = exam.schoolClass.academicYearId;
      const attempts = await tx.examAttempt.findMany({ where: { schoolId, examId }, select: { studentId: true, ...marked } });
      let ready = attempts.flatMap((attempt) => {
        const { score } = outcome(attempt);
        return score === null ? [] : [{ studentId: attempt.studentId, score }];
      });
      if (exam.kind === 'DAILY' && ready.length) {
        const daily = await tx.exam.findMany({
          where: { schoolId, kind: 'DAILY', subjectId: exam.subjectId, semester: exam.semester, schoolClass: { academicYearId } },
          select: { id: true, date: true, endTime: true },
        });
        const counted = daily.filter((row) => overAt(now, row)).map((row) => row.id);
        const all = await tx.examAttempt.findMany({
          where: { schoolId, examId: { in: counted }, studentId: { in: ready.map((row) => row.studentId) } },
          select: { studentId: true, ...marked },
        });
        ready = ready.map(({ studentId }) => ({
          studentId,
          score: mean(all.filter((row) => row.studentId === studentId).flatMap((row) => outcome(row).score ?? []))!,
        }));
      }
      const key = { schoolId, subjectId: exam.subjectId, academicYearId, semester: exam.semester, component: exam.kind };
      const existing = await tx.grade.findMany({ where: { ...key, studentId: { in: ready.map((row) => row.studentId) } }, select: { studentId: true, score: true } });
      const differing = existing.filter((row) => row.score !== ready.find((entry) => entry.studentId === row.studentId)!.score).length;
      if (differing && !body.overwrite) {
        throw new ConflictException(`${differing} siswa sudah punya nilai komponen ini yang berbeda. Kirim ulang dengan menimpa bila memang ingin menggantinya.`);
      }
      for (const row of ready) {
        const unique = { ...key, studentId: row.studentId };
        await tx.grade.upsert({
          where: { schoolId_studentId_subjectId_academicYearId_semester_component: unique },
          create: { ...unique, score: row.score },
          update: { score: row.score },
        });
      }
      await audit(tx, { ...actor(auth), action: 'grade.from_exam', targetType: 'exam', targetId: examId });
      return { written: ready.length, waiting: attempts.length - ready.length, replaced: differing, component: exam.kind, semester: exam.semester };
    });
  }

  @Roles(...STAFF)
  @Get(':id/essays')
  essays(@Auth() auth: AuthContext, @Param('id', { schema: id }) examId: string) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const exam = await tx.exam.findFirst({ where: { ...authored(auth), id: examId }, include: paper });
      if (!exam) throw new NotFoundException('Ujian tidak ditemukan.');
      const essays = exam.questions.filter(({ question }) => question.kind === 'ESSAY').map(({ question }) => question);
      const attempts = await tx.examAttempt.findMany({
        where: { schoolId: scope.schoolId, examId, essayCount: { gt: 0 } },
        select: { id: true, answers: true, essayScores: { select: { questionId: true, score: true } }, student: person },
        orderBy: { student: { fullName: 'asc' } },
      });
      return {
        title: exam.title,
        rows: attempts.map(({ id: attemptId, answers: given, essayScores, student }) => ({
          attemptId,
          ...student,
          essays: essays.flatMap((question) => {
            const answer = (given as Record<string, string>)[question.id];
            if (!answer) return [];
            const found = essayScores.find((row) => row.questionId === question.id);
            return [{ questionId: question.id, prompt: question.prompt, answer, score: found?.score ?? null }];
          }),
        })),
      };
    });
  }

  @Roles(...STAFF)
  @Put(':id/essay-scores')
  scoreEssay(@Auth() auth: AuthContext, @Param('id', { schema: id }) examId: string, @Body({ schema: essayScoreSchema }) body: z.infer<typeof essayScoreSchema>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    const { attemptId, questionId, score } = body;
    return this.db.run(scope, async (tx) => {
      const attempt = await tx.examAttempt.findFirst({
        where: { schoolId, id: attemptId, examId, exam: authored(auth) },
        select: { answers: true, exam: { select: { questions: { where: { questionId, question: { kind: 'ESSAY' } }, select: { questionId: true } } } } },
      });
      if (!attempt?.exam.questions.length || !(attempt.answers as Record<string, string>)[questionId]) {
        throw new NotFoundException('Jawaban esai tidak ditemukan.');
      }
      await tx.essayScore.upsert({
        where: { schoolId_attemptId_questionId: { schoolId, attemptId, questionId } },
        create: { schoolId, attemptId, questionId, score, scoredByUserId: auth.userId },
        update: { score, scoredByUserId: auth.userId },
      });
      await audit(tx, { ...actor(auth), action: 'exam.essay_score', targetType: 'exam_attempt', targetId: attemptId });
      return { saved: true };
    });
  }

  @Roles('STUDENT')
  @Post(':id/open')
  @HttpCode(200)
  @Throttle(perSession(20))
  open(@Auth() auth: AuthContext, @Param('id', { schema: id }) examId: string, @Body({ schema: openSchema }) body: z.infer<typeof openSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const { exam, student } = await this.admit(tx, auth, examId, body.token, 0);
      const key = { schoolId: scope.schoolId, examId, studentId: student.id };
      const session = await tx.examSession.upsert({
        where: { schoolId_examId_studentId: key }, create: key, update: { lastSeenAt: new Date() },
      });
      return {
        title: exam.title,
        endTime: exam.endTime,
        draft: session.draft,
        questions: exam.questions.map(({ question }) => ({
          id: question.id,
          kind: question.kind,
          prompt: question.prompt,
          options: question.kind === 'CHOICE' ? { A: question.optionA, B: question.optionB, C: question.optionC, D: question.optionD } : null,
        })),
      };
    });
  }

  /** Keeps the answers on the server while the student works, and counts how often the page was left. */
  @Roles('STUDENT')
  @Post(':id/save')
  @HttpCode(200)
  @Throttle(perSession(30))
  save(@Auth() auth: AuthContext, @Param('id', { schema: id }) examId: string, @Body({ schema: saveSchema }) body: z.infer<typeof saveSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const { exam, student } = await this.admit(tx, auth, examId, body.token, GRACE_MINUTES);
      const key = { schoolId: scope.schoolId, examId, studentId: student.id };
      const draft = mark(exam.questions, body.answers).answers;
      const now = new Date();
      await tx.examSession.upsert({
        where: { schoolId_examId_studentId: key },
        create: { ...key, draft, leaveCount: body.leaves },
        update: { draft, lastSeenAt: now, leaveCount: { increment: body.leaves } },
      });
      return { savedAt: now };
    });
  }

  @Roles('STUDENT')
  @Post(':id/submit')
  @HttpCode(200)
  @Throttle(perSession(20))
  submit(@Auth() auth: AuthContext, @Param('id', { schema: id }) examId: string, @Body({ schema: submitSchema }) body: z.infer<typeof submitSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const { exam, student } = await this.admit(tx, auth, examId, body.token, GRACE_MINUTES);
      const result = mark(exam.questions, body.answers);
      await tx.examAttempt.create({ data: { schoolId: scope.schoolId, examId, studentId: student.id, ...result } });
      await audit(tx, { ...actor(auth), action: 'exam.submit', targetType: 'exam', targetId: examId });
      return outcome({ ...result, essayScores: [] });
    });
  }

  private async admit(tx: Tx, auth: AuthContext, examId: string, token: string, grace: number) {
    const student = await ownStudent(tx, auth);
    const exam = student.classId
      ? await tx.exam.findFirst({ where: { ...wholeSchool(auth), id: examId, classId: student.classId }, include: paper })
      : null;
    if (!exam) throw new NotFoundException('Ujian tidak ditemukan.');
    const now = await schoolNow(tx, exam.schoolId);
    const inWindow = day(exam.date) === day(now.today) && now.time >= exam.startTime && minutes(now.time) <= minutes(exam.endTime) + grace;
    if (!inWindow) throw new ForbiddenException('Ujian belum dibuka atau sudah berakhir.');
    if (token !== exam.token) throw new BadRequestException('Token ujian salah.');
    const done = await tx.examAttempt.findFirst({ where: { schoolId: exam.schoolId, examId, studentId: student.id }, select: { id: true } });
    if (done) throw new ConflictException('Anda sudah mengumpulkan ujian ini.');
    return { exam, student };
  }

  /** The class list of an exam, with each student's submission and open session. */
  private async roster(tx: Tx, auth: AuthContext, examId: string) {
    const exam = await tx.exam.findFirst({
      where: { ...authored(auth), id: examId },
      select: { schoolId: true, title: true, classId: true, date: true, endTime: true, _count: { select: { questions: true } } },
    });
    if (!exam) throw new NotFoundException('Ujian tidak ditemukan.');
    const { schoolId } = exam;
    const attempts = await tx.examAttempt.findMany({
      where: { schoolId, examId }, select: { ...marked, studentId: true, answers: true, collected: true, student: person },
    });
    const sessions = await tx.examSession.findMany({ where: { schoolId, examId } });
    const enrolled = await tx.classStudent.findMany({
      where: { schoolId, classId: exam.classId, endDate: null }, select: { studentId: true, student: person },
    });
    // Students who have since left the class still appear if they took part.
    const people = new Map([...enrolled, ...attempts].map((row) => [row.studentId, row.student]));
    const rows = [...people]
      .map(([studentId, student]) => ({
        studentId,
        ...student,
        attempt: attempts.find((row) => row.studentId === studentId),
        session: sessions.find((row) => row.studentId === studentId),
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    return { exam, title: exam.title, total: exam._count.questions, rows };
  }

  private async check(tx: Tx, auth: AuthContext, exam: ExamInput) {
    await assertTeaches(tx, auth, exam.subjectId, exam.classId);
    const usable = await tx.question.count({ where: { ...authored(auth), subjectId: exam.subjectId, id: { in: exam.questionIds } } });
    if (usable !== exam.questionIds.length) throw new BadRequestException('Ada soal yang tidak tersedia untuk mata pelajaran ini.');
  }

  private attach(tx: Tx, schoolId: string, examId: string, questionIds: string[]) {
    return tx.examQuestion.createMany({ data: questionIds.map((questionId, position) => ({ schoolId, examId, questionId, position })) });
  }

  private async mustBeUntouched(tx: Tx, auth: AuthContext, examId: string) {
    const exam = await tx.exam.findFirst({ where: { ...authored(auth), id: examId }, select: { _count: { select: { attempts: true, sessions: true } } } });
    if (!exam) throw new NotFoundException('Ujian tidak ditemukan.');
    if (exam._count.attempts + exam._count.sessions > 0) throw new ConflictException('Ujian sudah dibuka siswa sehingga tidak dapat diubah.');
  }
}
