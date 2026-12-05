// Lending printed books: a student asks, an administrator hands the copy over and takes it back.
import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { day, schoolNow } from '../common/school-time.js';
import { date, id } from '../common/schemas.js';
import { Db, type Tx } from '../database/db.js';
import { Prisma } from '../generated/prisma/client.js';
import { studentsVisibleTo } from '../students/students.service.js';
import { ADMIN, ownStudent, wholeSchool } from './scopes.js';

const listSchema = z.strictObject({ status: z.enum(['REQUESTED', 'BORROWED', 'RETURNED', 'REJECTED', 'CANCELLED']).optional() });
const dueSchema = z.strictObject({ dueDate: date });
const lendSchema = dueSchema.extend({ studentId: id });

const MAX_REQUESTS = 5;

/** Locks the book row, so two hand-overs at once cannot both take the last copy. */
async function takeCopy(tx: Tx, schoolId: string, bookId: string) {
  await tx.$queryRaw`SELECT id FROM books WHERE school_id = ${schoolId}::uuid AND id = ${bookId}::uuid FOR UPDATE`;
  const book = await tx.book.findFirst({ where: { schoolId, id: bookId }, select: { copies: true } });
  if (!book) throw new NotFoundException('Buku tidak ditemukan.');
  const out = await tx.bookLoan.count({ where: { schoolId, bookId, status: 'BORROWED' } });
  if (out >= book.copies) throw new ConflictException('Tidak ada eksemplar yang tersedia.');
}

async function dates(tx: Tx, schoolId: string, dueDate: string) {
  const { today } = await schoolNow(tx, schoolId);
  if (dueDate < day(today)) throw new BadRequestException('Tanggal kembali tidak boleh sudah lewat.');
  return { borrowedOn: today, dueDate: new Date(dueDate) };
}

const duplicate = (error: unknown) => {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new ConflictException('Buku ini sudah dipinjam atau sedang diajukan oleh siswa tersebut.');
  }
  throw error;
};

@Controller()
export class LibraryController {
  constructor(private readonly db: Db) {}

  @Roles('SCHOOL_ADMIN', 'STUDENT', 'GUARDIAN')
  @Get('book-loans')
  loans(@Auth() auth: AuthContext, @Query({ schema: listSchema }) query: z.infer<typeof listSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const { today } = await schoolNow(tx, scope.schoolId);
      const rows = await tx.bookLoan.findMany({
        where: { ...wholeSchool(auth), status: query.status, student: studentsVisibleTo(auth) },
        select: {
          id: true, status: true, requestedAt: true, borrowedOn: true, dueDate: true, returnedOn: true,
          book: { select: { title: true } }, student: { select: { fullName: true, studentNumber: true } },
        },
        orderBy: [{ status: 'asc' }, { requestedAt: 'desc' }],
        take: 200,
      });
      return rows.map(({ borrowedOn, dueDate, returnedOn, ...row }) => ({
        ...row,
        borrowedOn: borrowedOn && day(borrowedOn),
        dueDate: dueDate && day(dueDate),
        returnedOn: returnedOn && day(returnedOn),
        overdue: row.status === 'BORROWED' && !!dueDate && dueDate < today,
      }));
    });
  }

  @Roles('STUDENT')
  @Post('books/:id/borrow')
  request(@Auth() auth: AuthContext, @Param('id', { schema: id }) bookId: string) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db
      .run(scope, async (tx) => {
        const student = await ownStudent(tx, auth);
        const book = await tx.book.findFirst({ where: { schoolId, id: bookId, copies: { gt: 0 } }, select: { id: true } });
        if (!book) throw new NotFoundException('Buku yang bisa dipinjam tidak ditemukan.');
        const waiting = await tx.bookLoan.count({ where: { schoolId, studentId: student.id, status: 'REQUESTED' } });
        if (waiting >= MAX_REQUESTS) throw new ConflictException(`Maksimal ${MAX_REQUESTS} pengajuan yang menunggu.`);
        const loan = await tx.bookLoan.create({ data: { schoolId, bookId, studentId: student.id }, select: { id: true, status: true } });
        await audit(tx, { ...actor(auth), action: 'loan.request', targetType: 'book_loan', targetId: loan.id });
        return loan;
      })
      .catch(duplicate);
  }

  @Roles(...ADMIN)
  @Post('books/:id/lend')
  lend(@Auth() auth: AuthContext, @Param('id', { schema: id }) bookId: string, @Body({ schema: lendSchema }) body: z.infer<typeof lendSchema>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db
      .run(scope, async (tx) => {
        const student = await tx.student.findFirst({ where: { schoolId, id: body.studentId }, select: { id: true } });
        if (!student) throw new NotFoundException('Siswa tidak ditemukan.');
        await takeCopy(tx, schoolId, bookId);
        const loan = await tx.bookLoan.create({
          data: { schoolId, bookId, studentId: student.id, status: 'BORROWED', ...(await dates(tx, schoolId, body.dueDate)) },
          select: { id: true, status: true },
        });
        await audit(tx, { ...actor(auth), action: 'loan.lend', targetType: 'book_loan', targetId: loan.id });
        return loan;
      })
      .catch(duplicate);
  }

  @Roles(...ADMIN)
  @Post('book-loans/:id/approve')
  @HttpCode(200)
  approve(@Auth() auth: AuthContext, @Param('id', { schema: id }) loanId: string, @Body({ schema: dueSchema }) body: z.infer<typeof dueSchema>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const loan = await tx.bookLoan.findFirst({ where: { schoolId, id: loanId, status: 'REQUESTED' }, select: { bookId: true } });
      if (!loan) throw new NotFoundException('Pengajuan tidak ditemukan.');
      await takeCopy(tx, schoolId, loan.bookId);
      await this.move(tx, auth, loanId, 'REQUESTED', { status: 'BORROWED', ...(await dates(tx, schoolId, body.dueDate)) }, 'loan.approve');
      return { updated: true };
    });
  }

  @Roles(...ADMIN)
  @Post('book-loans/:id/reject')
  @HttpCode(200)
  reject(@Auth() auth: AuthContext, @Param('id', { schema: id }) loanId: string) {
    return this.db.run(tenant(auth), (tx) => this.move(tx, auth, loanId, 'REQUESTED', { status: 'REJECTED' }, 'loan.reject'));
  }

  @Roles(...ADMIN)
  @Post('book-loans/:id/return')
  @HttpCode(200)
  giveBack(@Auth() auth: AuthContext, @Param('id', { schema: id }) loanId: string) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const { today } = await schoolNow(tx, scope.schoolId);
      return this.move(tx, auth, loanId, 'BORROWED', { status: 'RETURNED', returnedOn: today }, 'loan.return');
    });
  }

  @Roles('STUDENT')
  @Post('book-loans/:id/cancel')
  @HttpCode(200)
  cancel(@Auth() auth: AuthContext, @Param('id', { schema: id }) loanId: string) {
    return this.db.run(tenant(auth), (tx) =>
      this.move(tx, auth, loanId, 'REQUESTED', { status: 'CANCELLED' }, 'loan.cancel', { student: { userId: auth.userId } }),
    );
  }

  private async move(
    tx: Tx,
    auth: AuthContext,
    loanId: string,
    from: 'REQUESTED' | 'BORROWED',
    data: Prisma.BookLoanUpdateManyMutationInput,
    action: string,
    own: Prisma.BookLoanWhereInput = {},
  ) {
    const { count } = await tx.bookLoan.updateMany({ where: { ...own, ...wholeSchool(auth), id: loanId, status: from }, data });
    if (!count) throw new NotFoundException('Peminjaman tidak ditemukan atau statusnya sudah berubah.');
    await audit(tx, { ...actor(auth), action, targetType: 'book_loan', targetId: loanId });
    return { updated: true };
  }
}
