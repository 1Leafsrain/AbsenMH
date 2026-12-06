// The plain school records: who may read, who may write, and what is accepted.
import { ConflictException } from '@nestjs/common';
import { z } from 'zod';
import type { AuthContext } from '../auth/context.js';
import { date, id, text } from '../common/schemas.js';
import { fileInfo } from '../files/files.js';
import { studentsVisibleTo } from '../students/students.service.js';
import type { Resource } from './resource.js';
import { ADMIN, assertTeaches, classesOf, EVERYONE, materialsVisibleTo, roleOf, STAFF, wholeSchool } from './scopes.js';

export const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Jam harus berformat JJ:MM.');
/** Only web links: other schemes (javascript:, data:) would run in the reader's browser. */
export const link = z.string().trim().max(500).pipe(z.url({ protocol: /^https?$/, error: 'Tautan harus diawali http:// atau https://.' }));
const grade = z.number().int().min(1).max(12);
export const rupiah = z.number().int().min(0).max(1_000_000_000);

const byName = (name: string) => ({ select: { id: true, [name]: true } });
const ownWork = (auth: AuthContext) => (roleOf(auth) === 'TEACHER' ? { ...wholeSchool(auth), authorUserId: auth.userId } : wholeSchool(auth));
const author = (auth: AuthContext) => ({ authorUserId: auth.userId });
const ofStudents = (auth: AuthContext) => ({ ...wholeSchool(auth), student: studentsVisibleTo(auth) });
const studentName = { select: { id: true, fullName: true, studentNumber: true } };

const majors: Resource = {
  path: 'majors',
  model: 'major',
  read: EVERYONE,
  write: ADMIN,
  schema: z.strictObject({ code: text(20).toUpperCase(), name: text(100) }),
  orderBy: [{ name: 'asc' }],
};

const subjects: Resource = {
  path: 'subjects',
  model: 'subject',
  read: EVERYONE,
  write: ADMIN,
  schema: z.strictObject({ code: text(20).toUpperCase(), name: text(80) }),
  orderBy: [{ name: 'asc' }],
};

const lessons: Resource = {
  path: 'lessons',
  model: 'lesson',
  read: EVERYONE,
  write: ADMIN,
  schema: z
    .strictObject({
      classId: id,
      subjectId: id,
      teacherId: id,
      weekday: z.number().int().min(1).max(7),
      startTime: time,
      endTime: time,
      room: text(40).optional(),
    })
    .refine((slot) => slot.endTime > slot.startTime, { message: 'Jam selesai harus setelah jam mulai.' }),
  optional: ['room'],
  orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }],
  filters: {
    weekday: { schema: z.coerce.number().int().min(1).max(7), where: (weekday) => ({ weekday }) },
    classId: { schema: id, where: (classId) => ({ classId }) },
  },
  visible: (auth) => {
    if (roleOf(auth) === 'SCHOOL_ADMIN') return wholeSchool(auth);
    if (roleOf(auth) === 'TEACHER') return { ...wholeSchool(auth), teacher: { userId: auth.userId } };
    return { ...wholeSchool(auth), schoolClass: classesOf(auth) };
  },
  select: () => ({
    id: true, classId: true, subjectId: true, teacherId: true, weekday: true, startTime: true, endTime: true, room: true,
    subject: byName('name'), schoolClass: byName('name'), teacher: byName('fullName'),
  }),
  check: async (tx, auth, slot, existingId) => {
    const clash = await tx.lesson.findFirst({
      where: {
        ...wholeSchool(auth),
        id: existingId ? { not: existingId } : undefined,
        weekday: slot.weekday,
        startTime: { lt: slot.endTime },
        endTime: { gt: slot.startTime },
        OR: [{ classId: slot.classId }, { teacherId: slot.teacherId }],
      },
      select: { id: true },
    });
    if (clash) throw new ConflictException('Jadwal bentrok: kelas atau guru ini sudah terisi pada jam tersebut.');
  },
};

const materials: Resource = {
  path: 'materials',
  model: 'material',
  read: EVERYONE,
  write: STAFF,
  schema: z
    .strictObject({
      kind: z.enum(['MATERIAL', 'ASSIGNMENT', 'MODULE']),
      title: text(150),
      description: text(4000).optional(),
      linkUrl: link.optional(),
      fileId: id.optional(),
      dueDate: date.optional(),
      subjectId: id,
      classId: id.optional(),
    })
    .refine((item) => (item.kind === 'MODULE') === !item.classId, {
      message: 'Materi dan tugas wajib memilih kelas; modul guru tanpa kelas.',
    }),
  dates: ['dueDate'],
  optional: ['description', 'linkUrl', 'fileId', 'dueDate', 'classId'],
  files: ['fileId'],
  orderBy: [{ createdAt: 'desc' }],
  filters: {
    group: {
      schema: z.enum(['class', 'module']),
      where: (group) => ({ kind: group === 'module' ? 'MODULE' : { in: ['MATERIAL', 'ASSIGNMENT'] } }),
    },
  },
  visible: materialsVisibleTo,
  editable: ownWork,
  onCreate: author,
  select: (auth) => ({
    id: true, kind: true, title: true, description: true, linkUrl: true, dueDate: true, subjectId: true, classId: true,
    createdAt: true, subject: byName('name'), schoolClass: byName('name'), fileId: true, file: fileInfo,
    authorUserId: true,
    _count: { select: { submissions: true } },
    submissions: {
      where: { student: { userId: auth.userId } },
      select: { id: true, text: true, fileId: true, file: fileInfo, submittedAt: true, score: true, feedback: true },
    },
  }),
  view: ({ submissions, _count, authorUserId, ...row }, { auth }) => {
    const role = roleOf(auth);
    const manages = role === 'SCHOOL_ADMIN' || authorUserId === auth.userId;
    return {
      ...row,
      manages,
      submissionCount: manages ? _count.submissions : undefined,
      mySubmission: role === 'STUDENT' ? (submissions[0] ?? null) : undefined,
    };
  },
  check: async (tx, auth, item, existingId) => {
    if (item.classId) await assertTeaches(tx, auth, item.subjectId, item.classId);
    if (!existingId) return;
    const before = await tx.material.findFirst({
      where: { ...wholeSchool(auth), id: existingId },
      select: { kind: true, classId: true, subjectId: true, _count: { select: { submissions: true } } },
    });
    if (before?._count.submissions && (item.kind !== before.kind || item.classId !== before.classId || item.subjectId !== before.subjectId)) {
      throw new ConflictException('Jenis, kelas, dan mapel tugas yang sudah dikumpulkan tidak dapat diubah.');
    }
  },
};

const questions: Resource = {
  path: 'questions',
  model: 'question',
  read: STAFF,
  write: STAFF,
  schema: z
    .strictObject({
      subjectId: id,
      gradeLevel: grade,
      kind: z.enum(['CHOICE', 'ESSAY']).default('CHOICE'),
      prompt: text(2000),
      optionA: text(300).optional(),
      optionB: text(300).optional(),
      optionC: text(300).optional(),
      optionD: text(300).optional(),
      answer: z.enum(['A', 'B', 'C', 'D']).optional(),
    })
    .refine(
      (question) => {
        const parts = [question.optionA, question.optionB, question.optionC, question.optionD, question.answer];
        return parts.every((part) => (part === undefined) === (question.kind === 'ESSAY'));
      },
      { message: 'Pilihan ganda wajib punya empat pilihan dan kunci; esai tanpa keduanya.' },
    ),
  optional: ['optionA', 'optionB', 'optionC', 'optionD', 'answer'],
  orderBy: [{ createdAt: 'desc' }],
  filters: { subjectId: { schema: id, where: (subjectId) => ({ subjectId }) } },
  visible: ownWork,
  editable: ownWork,
  onCreate: author,
  select: () => ({
    id: true, subjectId: true, gradeLevel: true, kind: true, prompt: true, optionA: true, optionB: true, optionC: true,
    optionD: true, answer: true, subject: byName('name'),
  }),
  check: async (tx, auth, question, existingId) => {
    await assertTeaches(tx, auth, question.subjectId);
    if (!existingId) return;
    // Submitted answers were collected for the old kind.
    const used = await tx.question.count({
      where: { ...wholeSchool(auth), id: existingId, kind: { not: question.kind }, exams: { some: {} } },
    });
    if (used) throw new ConflictException('Jenis soal yang sudah dipakai ujian tidak dapat diubah.');
  },
};

const studentRecords: Resource = {
  path: 'student-records',
  model: 'studentRecord',
  read: EVERYONE,
  write: ADMIN,
  schema: z.strictObject({
    studentId: id,
    kind: z.enum(['ACADEMIC', 'NON_ACADEMIC']),
    title: text(150),
    description: text(2000).optional(),
    date,
  }),
  dates: ['date'],
  optional: ['description'],
  orderBy: [{ date: 'desc' }],
  filters: { studentId: { schema: id, where: (studentId) => ({ studentId }) } },
  visible: ofStudents,
  select: () => ({ id: true, studentId: true, kind: true, title: true, description: true, date: true, student: studentName }),
};

const applicants: Resource = {
  path: 'applicants',
  model: 'applicant',
  read: ADMIN,
  write: ADMIN,
  // ACCEPTED is set only by the accept action, which creates the student.
  schema: z.strictObject({
    fullName: text(),
    birthDate: date.optional(),
    previousSchool: text(150).optional(),
    parentName: text().optional(),
    parentPhone: z.string().trim().regex(/^\+?[0-9 -]{6,20}$/, 'Nomor telepon tidak valid.').optional(),
    note: text(1000).optional(),
    status: z.enum(['REGISTERED', 'VERIFIED', 'REJECTED']).default('REGISTERED'),
  }),
  dates: ['birthDate'],
  optional: ['birthDate', 'previousSchool', 'parentName', 'parentPhone', 'note'],
  orderBy: [{ createdAt: 'desc' }],
  editable: (auth) => ({ ...wholeSchool(auth), status: { not: 'ACCEPTED' } }),
};

const archiveDocuments: Resource = {
  path: 'archive-documents',
  model: 'archiveDocument',
  read: ADMIN,
  write: ADMIN,
  schema: z.strictObject({
    title: text(150), category: text(60), description: text(1000).optional(), linkUrl: link.optional(), fileId: id.optional(), date,
  }),
  dates: ['date'],
  optional: ['description', 'linkUrl', 'fileId'],
  files: ['fileId'],
  orderBy: [{ date: 'desc' }],
  select: () => ({
    id: true, title: true, category: true, description: true, linkUrl: true, date: true, fileId: true, file: fileInfo,
  }),
};

const books: Resource = {
  path: 'books',
  model: 'book',
  read: EVERYONE,
  write: ADMIN,
  schema: z
    .strictObject({
      title: text(150),
      author: text(120).optional(),
      description: text(1000).optional(),
      gradeLevel: grade.optional(),
      linkUrl: link.optional(),
      fileId: id.optional(),
      copies: z.number().int().min(0).max(1000).default(0),
    })
    .refine((book) => book.linkUrl || book.fileId || book.copies > 0, {
      message: 'Isi tautan, berkas, atau jumlah eksemplar yang bisa dipinjam.',
    }),
  optional: ['author', 'description', 'gradeLevel', 'linkUrl', 'fileId'],
  files: ['fileId'],
  orderBy: [{ title: 'asc' }],
  filters: { gradeLevel: { schema: z.coerce.number().int().min(1).max(12), where: (gradeLevel) => ({ gradeLevel }) } },
  select: (auth) => ({
    id: true, title: true, author: true, description: true, gradeLevel: true, linkUrl: true, fileId: true, file: fileInfo,
    copies: true,
    _count: { select: { loans: { where: { status: 'BORROWED' } } } },
    loans: {
      where: { status: { in: ['REQUESTED', 'BORROWED'] }, student: { userId: auth.userId } },
      select: { id: true, status: true },
    },
  }),
  view: ({ _count, loans, ...row }) => ({ ...row, available: Math.max(0, row.copies - _count.loans), myLoan: loans[0] ?? null }),
  check: async (tx, auth, book, existingId) => {
    if (!existingId) return;
    const out = await tx.bookLoan.count({ where: { ...wholeSchool(auth), bookId: existingId, status: 'BORROWED' } });
    if (book.copies < out) throw new ConflictException(`Masih ada ${out} eksemplar yang dipinjam.`);
  },
};

const canteenItems: Resource = {
  path: 'canteen-items',
  model: 'canteenItem',
  read: EVERYONE,
  write: ADMIN,
  schema: z.strictObject({
    name: text(100),
    price: rupiah,
    description: text(500).optional(),
    available: z.boolean().default(true),
    // Portions left; empty means not limited. Orders count it down and cancellations give it back.
    stock: z.number().int().min(0).max(100_000).nullable().optional(),
  }),
  optional: ['description', 'stock'],
  orderBy: [{ name: 'asc' }],
};

const achievements: Resource = {
  path: 'achievements',
  model: 'achievement',
  read: EVERYONE,
  write: ADMIN,
  schema: z.strictObject({
    title: text(200),
    holder: text(150),
    level: text(60).optional(),
    description: text(2000).optional(),
    date,
    studentId: id.optional(),
  }),
  dates: ['date'],
  optional: ['level', 'description', 'studentId'],
  orderBy: [{ date: 'desc' }],
};

const schoolRules: Resource = {
  path: 'school-rules',
  model: 'schoolRule',
  read: EVERYONE,
  write: ADMIN,
  schema: z.strictObject({ position: z.number().int().min(1).max(999), title: text(150), body: text(4000) }),
  orderBy: [{ position: 'asc' }],
};

const partnerships: Resource = {
  path: 'partnerships',
  model: 'partnership',
  read: STAFF,
  write: ADMIN,
  schema: z
    .strictObject({
      partnerName: text(150),
      kind: text(80).optional(),
      description: text(2000).optional(),
      linkUrl: link.optional(),
      startDate: date,
      endDate: date.optional(),
    })
    .refine((item) => !item.endDate || item.endDate >= item.startDate, { message: 'Tanggal selesai tidak boleh sebelum tanggal mulai.' }),
  dates: ['startDate', 'endDate'],
  optional: ['kind', 'description', 'linkUrl', 'endDate'],
  orderBy: [{ startDate: 'desc' }],
};

const extracurriculars: Resource = {
  path: 'extracurriculars',
  model: 'extracurricular',
  read: EVERYONE,
  write: ADMIN,
  schema: z.strictObject({ name: text(100), description: text(1000).optional(), schedule: text(120).optional(), coach: text(120).optional() }),
  optional: ['description', 'schedule', 'coach'],
  orderBy: [{ name: 'asc' }],
  select: (auth) => ({
    id: true, name: true, description: true, schedule: true, coach: true,
    _count: { select: { members: true } },
    members: { where: { student: { userId: auth.userId } }, select: { studentId: true } },
  }),
  view: ({ _count, members, ...row }) => ({ ...row, memberCount: _count.members, joined: members.length > 0 }),
};

const elections: Resource = {
  path: 'elections',
  model: 'election',
  read: ['SCHOOL_ADMIN', 'TEACHER', 'STUDENT'],
  write: ADMIN,
  schema: z
    .strictObject({ title: text(150), kind: z.enum(['CHAIR', 'FAVORITE_TEACHER']), startDate: date, endDate: date })
    .refine((item) => item.endDate >= item.startDate, { message: 'Tanggal selesai tidak boleh sebelum tanggal mulai.' }),
  dates: ['startDate', 'endDate'],
  orderBy: [{ endDate: 'desc' }],
  // Otherwise the dates could be moved to read the counts early and then reopen voting.
  check: async (tx, auth, _input, existingId) => {
    if (existingId && (await tx.electionVoter.count({ where: { ...wholeSchool(auth), electionId: existingId } }))) {
      throw new ConflictException('Pemilihan yang sudah menerima suara tidak dapat diubah.');
    }
  },
  select: (auth) => ({
    id: true, title: true, kind: true, startDate: true, endDate: true,
    candidates: { select: { id: true, name: true, statement: true, votes: true }, orderBy: [{ name: 'asc' }, { id: 'asc' }] },
    voters: { where: { userId: auth.userId }, select: { userId: true } },
  }),
  // Counts stay hidden from everyone until voting has closed: live counts would steer voters, and an
  // administrator could match each change against the time of a vote in the audit log.
  view: ({ voters, candidates, ...row }, { today }) => {
    const todayText = today.toISOString().slice(0, 10);
    const closed = row.endDate < todayText;
    return {
      ...row,
      voted: voters.length > 0,
      open: row.startDate <= todayText && !closed,
      candidates: candidates.map(({ votes, ...candidate }: { votes: number }) => (closed ? { ...candidate, votes } : candidate)),
    };
  },
};

export const resources: Resource[] = [
  majors, subjects, lessons, materials, questions, studentRecords, applicants, archiveDocuments, books, canteenItems,
  achievements, schoolRules, partnerships, extracurriculars, elections,
];
