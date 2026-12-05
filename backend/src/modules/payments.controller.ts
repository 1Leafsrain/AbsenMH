// Payment confirmations: the money moves outside the app (e.g. a bank transfer). A family sends the proof and
// an administrator checks it against the school's account before marking the bill paid.
import { Body, ConflictException, Controller, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { id, text } from '../common/schemas.js';
import { Db, type Tx } from '../database/db.js';
import { claimFile } from '../files/files.js';
import { Prisma } from '../generated/prisma/client.js';
import { studentsVisibleTo } from '../students/students.service.js';
import { ADMIN, wholeSchool } from './scopes.js';

const sendSchema = z.strictObject({ fileId: id, note: text(200).optional() });
const rejectSchema = z.strictObject({ note: text(200) });

@Controller()
export class PaymentsController {
  constructor(private readonly db: Db) {}

  @Roles('STUDENT', 'GUARDIAN')
  @Post('bills/:id/confirmations')
  async send(@Auth() auth: AuthContext, @Param('id', { schema: id }) billId: string, @Body({ schema: sendSchema }) body: z.infer<typeof sendSchema>) {
    const scope = tenant(auth);
    try {
      return await this.db.run(scope, async (tx) => {
        const bill = await tx.bill.findFirst({
          where: { ...wholeSchool(auth), id: billId, status: 'UNPAID', student: studentsVisibleTo(auth) }, select: { id: true },
        });
        if (!bill) throw new NotFoundException('Tagihan belum lunas tidak ditemukan.');
        await claimFile(tx, auth, body.fileId, 'PAYMENT_PROOF');
        const created = await tx.paymentConfirmation.create({
          data: { ...body, schoolId: scope.schoolId, billId, submittedByUserId: auth.userId },
          select: { id: true, status: true },
        });
        await audit(tx, { ...actor(auth), action: 'payment.confirm', targetType: 'bill', targetId: billId });
        return created;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Bukti untuk tagihan ini masih menunggu diperiksa.');
      }
      throw error;
    }
  }

  @Roles(...ADMIN)
  @Post('payment-confirmations/:id/approve')
  @HttpCode(200)
  approve(@Auth() auth: AuthContext, @Param('id', { schema: id }) confirmationId: string) {
    return this.db.run(tenant(auth), async (tx) => {
      const billId = await this.decide(tx, auth, confirmationId, { status: 'APPROVED' });
      const { count } = await tx.bill.updateMany({
        where: { ...wholeSchool(auth), id: billId, status: 'UNPAID' },
        data: { status: 'PAID', paidAt: new Date(), paidNote: 'Bukti pembayaran diterima' },
      });
      if (!count) throw new ConflictException('Tagihan sudah berstatus lunas.');
      await audit(tx, { ...actor(auth), action: 'payment.approve', targetType: 'bill', targetId: billId });
      return { updated: true };
    });
  }

  @Roles(...ADMIN)
  @Post('payment-confirmations/:id/reject')
  @HttpCode(200)
  reject(@Auth() auth: AuthContext, @Param('id', { schema: id }) confirmationId: string, @Body({ schema: rejectSchema }) body: z.infer<typeof rejectSchema>) {
    return this.db.run(tenant(auth), async (tx) => {
      const billId = await this.decide(tx, auth, confirmationId, { status: 'REJECTED', reviewNote: body.note });
      await audit(tx, { ...actor(auth), action: 'payment.reject', targetType: 'bill', targetId: billId });
      return { updated: true };
    });
  }

  private async decide(tx: Tx, auth: AuthContext, confirmationId: string, data: Prisma.PaymentConfirmationUpdateManyMutationInput) {
    const where = { ...wholeSchool(auth), id: confirmationId, status: 'PENDING' as const };
    const found = await tx.paymentConfirmation.findFirst({ where, select: { billId: true } });
    const { count } = await tx.paymentConfirmation.updateMany({ where, data: { ...data, reviewedAt: new Date() } });
    if (!found || !count) throw new NotFoundException('Konfirmasi tidak ditemukan atau sudah diperiksa.');
    return found.billId;
  }
}
