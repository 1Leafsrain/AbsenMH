// The question bank: the subjects a member works with, the question papers ("paket soal") of each subject, and one
// paper with its questions, which is written and saved at once like a form. Teachers see the subjects on their
// timetable and the papers they wrote; administrators see every subject and paper (ADR 0015).
import { BadRequestException, Body, ConflictException, Controller, Delete, Get, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { id, text } from '../common/schemas.js';
import { Db, type Tx } from '../database/db.js';
import { assertTeaches, roleOf, STAFF, subjectsOf, wholeSchool } from './scopes.js';

/** One paper holds at most this many questions; an exam takes at most 100 too. */
export const MAX_PAPER_QUESTIONS = 100;

const questionSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    id: id.optional(),
    kind: z.literal('CHOICE'),
    prompt: text(2000),
    optionA: text(300),
    optionB: text(300),
    optionC: text(300),
    optionD: text(300),
    answer: z.enum(['A', 'B', 'C', 'D']),
  }),
  z.strictObject({ id: id.optional(), kind: z.literal('ESSAY'), prompt: text(2000) }),
]);
const paperFields = {
  gradeLevel: z.number().int().min(1).max(12),
  kind: z.enum(['DAILY', 'MIDTERM', 'FINAL']),
  title: text(150),
  description: text(1000).optional(),
  questions: z
    .array(questionSchema)
    .min(1, 'Tambahkan minimal satu soal.')
    .max(MAX_PAPER_QUESTIONS, `Maksimal ${MAX_PAPER_QUESTIONS} soal per paket.`)
    .refine((list) => {
      const ids = list.flatMap((question) => (question.id ? [question.id] : []));
      return new Set(ids).size === ids.length;
    }, 'Soal yang sama muncul dua kali.'),
};
const createSchema = z.strictObject({ subjectId: id, ...paperFields });
/** The subject stays: questions already in exams belong to that subject. */
const updateSchema = z.strictObject(paperFields);
const listQuery = z.strictObject({ subjectId: id });

type Incoming = z.infer<typeof questionSchema>;

/** Teachers work on the papers they wrote, administrators on every paper of the school. */
const papersOf = (auth: AuthContext) => (roleOf(auth) === 'TEACHER' ? { ...wholeSchool(auth), authorUserId: auth.userId } : wholeSchool(auth));

/** Question columns from a form question: an essay has no options and no key. */
function columns(question: Incoming) {
  return question.kind === 'CHOICE'
    ? { kind: question.kind, prompt: question.prompt, optionA: question.optionA, optionB: question.optionB, optionC: question.optionC, optionD: question.optionD, answer: question.answer }
    : { kind: question.kind, prompt: question.prompt, optionA: null, optionB: null, optionC: null, optionD: null, answer: null };
}

const short = (prompt: string) => (prompt.length > 60 ? `${prompt.slice(0, 57)}...` : prompt);

@Controller('question-sets')
export class QuestionSetsController {
  constructor(private readonly db: Db) {}

  /** The subjects shown as the bank's menu, with how many papers and questions the member has in each. */
  @Roles(...STAFF)
  @Get('subjects')
  subjects(@Auth() auth: AuthContext) {
    return this.db.run(tenant(auth), async (tx) => {
      const subjects = await tx.subject.findMany({ where: subjectsOf(auth), select: { id: true, code: true, name: true }, orderBy: [{ name: 'asc' }, { id: 'asc' }] });
      const papers = await tx.questionSet.groupBy({ by: ['subjectId'], where: { ...papersOf(auth), subjectId: { in: subjects.map((row) => row.id) } }, _count: { _all: true } });
      const questions = await tx.question.groupBy({ by: ['subjectId'], where: { set: papersOf(auth), subjectId: { in: subjects.map((row) => row.id) } }, _count: { _all: true } });
      const count = (rows: { subjectId: string; _count: { _all: number } }[], subjectId: string) => rows.find((row) => row.subjectId === subjectId)?._count._all ?? 0;
      return subjects.map((subject) => ({ ...subject, papers: count(papers, subject.id), questions: count(questions, subject.id) }));
    });
  }

  /** The papers of one subject, newest change first. */
  @Roles(...STAFF)
  @Get()
  list(@Auth() auth: AuthContext, @Query({ schema: listQuery }) query: z.infer<typeof listQuery>) {
    return this.db.run(tenant(auth), async (tx) => {
      const subject = await this.subject(tx, auth, query.subjectId);
      const papers = await tx.questionSet.findMany({
        where: { ...papersOf(auth), subjectId: subject.id },
        select: {
          id: true, title: true, kind: true, description: true, gradeLevel: true, authorUserId: true, updatedAt: true,
          questions: { select: { kind: true, _count: { select: { exams: true } } } },
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        take: 500,
      });
      const authors = await this.authorNames(papers.map((paper) => paper.authorUserId));
      return {
        subject,
        papers: papers.map(({ questions, authorUserId, ...paper }) => ({
          ...paper,
          author: authors.get(authorUserId) ?? null,
          questions: questions.length,
          essays: questions.filter((question) => question.kind === 'ESSAY').length,
          inExams: questions.some((question) => question._count.exams > 0),
        })),
      };
    });
  }

  @Roles(...STAFF)
  @Get(':id')
  one(@Auth() auth: AuthContext, @Param('id', { schema: id }) paperId: string) {
    return this.db.run(tenant(auth), async (tx) => {
      const paper = await this.paper(tx, auth, paperId);
      const subject = await this.subject(tx, auth, paper.subjectId);
      const questions = await tx.question.findMany({
        where: { ...wholeSchool(auth), setId: paper.id },
        select: { id: true, kind: true, prompt: true, optionA: true, optionB: true, optionC: true, optionD: true, answer: true, _count: { select: { exams: true } } },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
      });
      return {
        id: paper.id, title: paper.title, kind: paper.kind, description: paper.description, gradeLevel: paper.gradeLevel, updatedAt: paper.updatedAt, subject,
        questions: questions.map(({ _count, ...question }) => ({ ...question, inExams: _count.exams })),
      };
    });
  }

  @Roles(...STAFF)
  @Post()
  create(@Auth() auth: AuthContext, @Body({ schema: createSchema }) body: z.infer<typeof createSchema>) {
    return this.db.run(tenant(auth), async (tx) => {
      const subject = await this.subject(tx, auth, body.subjectId);
      if (body.questions.some((question) => question.id)) throw new BadRequestException('Soal baru belum punya id.');
      const schoolId = wholeSchool(auth).schoolId;
      const paper = await tx.questionSet.create({
        data: { schoolId, subjectId: subject.id, gradeLevel: body.gradeLevel, kind: body.kind, title: body.title, description: body.description ?? null, authorUserId: auth.userId },
        select: { id: true },
      });
      await tx.question.createMany({
        data: body.questions.map((question, index) => ({
          schoolId, subjectId: subject.id, gradeLevel: body.gradeLevel, setId: paper.id, position: index + 1, authorUserId: auth.userId, ...columns(question),
        })),
      });
      await audit(tx, { ...actor(auth), action: 'question_set.create', targetType: 'question_set', targetId: paper.id });
      return { id: paper.id, questions: body.questions.length };
    });
  }

  /**
   * Saves the whole paper as the form shows it: questions with an id are changed, new ones added, missing ones removed.
   * A question already in an exam may be corrected but not removed, nor turned from multiple choice into an essay.
   */
  @Roles(...STAFF)
  @Put(':id')
  update(@Auth() auth: AuthContext, @Param('id', { schema: id }) paperId: string, @Body({ schema: updateSchema }) body: z.infer<typeof updateSchema>) {
    return this.db.run(tenant(auth), async (tx) => {
      const paper = await this.paper(tx, auth, paperId);
      await this.subject(tx, auth, paper.subjectId);
      const schoolId = wholeSchool(auth).schoolId;
      const existing = await tx.question.findMany({
        where: { schoolId, setId: paper.id },
        select: { id: true, kind: true, prompt: true, _count: { select: { exams: true } } },
      });
      const byId = new Map(existing.map((question) => [question.id, question]));
      const kept = new Set<string>();
      body.questions.forEach((question, index) => {
        if (!question.id) return;
        const before = byId.get(question.id);
        if (!before) throw new BadRequestException(`Soal nomor ${index + 1} tidak ada di paket ini. Muat ulang halaman.`);
        if (before._count.exams && before.kind !== question.kind) throw new ConflictException(`Soal nomor ${index + 1} sudah dipakai ujian, jadi jenisnya tidak dapat diubah.`);
        kept.add(question.id);
      });
      const removed = existing.filter((question) => !kept.has(question.id));
      const used = removed.find((question) => question._count.exams);
      if (used) throw new ConflictException(`Soal "${short(used.prompt)}" sudah dipakai ujian, jadi tidak dapat dihapus dari paket.`);

      // The grade moves to the paper's questions through the cascading foreign key.
      await tx.questionSet.update({
        where: { id: paper.id },
        data: { gradeLevel: body.gradeLevel, kind: body.kind, title: body.title, description: body.description ?? null },
      });
      if (removed.length) await tx.question.deleteMany({ where: { schoolId, setId: paper.id, id: { in: removed.map((question) => question.id) } } });
      for (const [index, question] of body.questions.entries()) {
        if (question.id) {
          await tx.question.update({ where: { id: question.id }, data: { position: index + 1, ...columns(question) } });
        } else {
          await tx.question.create({
            data: { schoolId, subjectId: paper.subjectId, gradeLevel: body.gradeLevel, setId: paper.id, position: index + 1, authorUserId: auth.userId, ...columns(question) },
          });
        }
      }
      await audit(tx, { ...actor(auth), action: 'question_set.update', targetType: 'question_set', targetId: paper.id });
      return { id: paper.id, questions: body.questions.length };
    });
  }

  @Roles(...STAFF)
  @Delete(':id')
  remove(@Auth() auth: AuthContext, @Param('id', { schema: id }) paperId: string) {
    return this.db.run(tenant(auth), async (tx) => {
      const paper = await this.paper(tx, auth, paperId);
      await this.subject(tx, auth, paper.subjectId);
      const schoolId = wholeSchool(auth).schoolId;
      const inExams = await tx.examQuestion.count({ where: { schoolId, question: { setId: paper.id } } });
      if (inExams) throw new ConflictException('Paket ini berisi soal yang sudah dipakai ujian, jadi tidak dapat dihapus.');
      await tx.question.deleteMany({ where: { schoolId, setId: paper.id } });
      await tx.questionSet.delete({ where: { id: paper.id } });
      await audit(tx, { ...actor(auth), action: 'question_set.delete', targetType: 'question_set', targetId: paper.id });
      return { deleted: true };
    });
  }

  /** A subject the member works with, or 404 for another school's and 403 for one not on a teacher's timetable. */
  private async subject(tx: Tx, auth: AuthContext, subjectId: string) {
    const subject = await tx.subject.findFirst({ where: { ...wholeSchool(auth), id: subjectId }, select: { id: true, code: true, name: true } });
    if (!subject) throw new NotFoundException('Mata pelajaran tidak ditemukan.');
    await assertTeaches(tx, auth, subject.id);
    return subject;
  }

  private async paper(tx: Tx, auth: AuthContext, paperId: string) {
    const paper = await tx.questionSet.findFirst({ where: { ...papersOf(auth), id: paperId } });
    if (!paper) throw new NotFoundException('Paket soal tidak ditemukan.');
    return paper;
  }

  /** Writers' names for administrators, who see every teacher's papers. Users are a platform-wide table. */
  private async authorNames(userIds: string[]) {
    const users = await this.db.global.user.findMany({ where: { id: { in: [...new Set(userIds)] } }, select: { id: true, fullName: true } });
    return new Map(users.map((user) => [user.id, user.fullName]));
  }
}
