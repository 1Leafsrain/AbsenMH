// Canteen pre-orders, paid in cash at the counter. Prices come from the menu, never from the request.
import { Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { id, text } from '../common/schemas.js';
import { Db, type Tx } from '../database/db.js';
import type { OrderStatus } from '../generated/prisma/client.js';
import { ADMIN, roleOf, wholeSchool } from './scopes.js';

const orderSchema = z.strictObject({
  items: z
    .array(z.strictObject({ itemId: id, quantity: z.number().int().min(1).max(20) }))
    .min(1)
    .max(20)
    .refine((list) => new Set(list.map((line) => line.itemId)).size === list.length, 'Menu tidak boleh berulang.'),
  note: text(200).optional(),
});
const status = z.enum(['PENDING', 'READY', 'COMPLETED', 'CANCELLED']);
const listSchema = z.strictObject({ status: status.optional() });
const moveSchema = z.strictObject({ status: z.enum(['READY', 'COMPLETED', 'CANCELLED']) });

const MAX_WAITING = 3;
const FROM: Record<'READY' | 'COMPLETED' | 'CANCELLED', OrderStatus[]> = {
  READY: ['PENDING'],
  COMPLETED: ['READY'],
  CANCELLED: ['PENDING', 'READY'],
};

@Controller('canteen-orders')
export class CanteenController {
  constructor(private readonly db: Db) {}

  @Roles('SCHOOL_ADMIN', 'TEACHER', 'STUDENT')
  @Get()
  list(@Auth() auth: AuthContext, @Query({ schema: listSchema }) query: z.infer<typeof listSchema>) {
    return this.db.run(tenant(auth), async (tx) => {
      const own = roleOf(auth) === 'SCHOOL_ADMIN' ? {} : { userId: auth.userId };
      return tx.canteenOrder.findMany({
        where: { ...wholeSchool(auth), ...own, status: query.status },
        select: {
          id: true, ordererName: true, status: true, total: true, note: true, createdAt: true,
          items: { select: { name: true, price: true, quantity: true }, orderBy: { position: 'asc' } },
        },
        orderBy: [{ createdAt: 'desc' }],
        take: 100,
      });
    });
  }

  @Roles('TEACHER', 'STUDENT')
  @Post()
  order(@Auth() auth: AuthContext, @Body({ schema: orderSchema }) body: z.infer<typeof orderSchema>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const waiting = await tx.canteenOrder.count({ where: { schoolId, userId: auth.userId, status: 'PENDING' } });
      if (waiting >= MAX_WAITING) throw new ConflictException(`Maksimal ${MAX_WAITING} pesanan yang belum disiapkan.`);
      const menu = await tx.canteenItem.findMany({ where: { schoolId, available: true, id: { in: body.items.map((line) => line.itemId) } } });
      if (menu.length !== body.items.length) throw new ConflictException('Ada menu yang tidak tersedia lagi.');
      const lines = body.items.map((line, position) => {
        const item = menu.find((row) => row.id === line.itemId)!;
        return { schoolId, position, itemId: item.id, name: item.name, price: item.price, quantity: line.quantity };
      });
      // Counted down in the same statement that checks it, so two orders for the last portion cannot both succeed.
      for (const line of body.items) {
        if (menu.find((row) => row.id === line.itemId)!.stock === null) continue;
        const { count } = await tx.canteenItem.updateMany({
          where: { schoolId, id: line.itemId, stock: { gte: line.quantity } }, data: { stock: { decrement: line.quantity } },
        });
        if (!count) throw new ConflictException('Stok salah satu menu tidak cukup.');
      }
      const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
      const created = await tx.canteenOrder.create({
        data: { schoolId, userId: auth.userId, ordererName: auth.fullName, total, note: body.note },
        select: { id: true, total: true },
      });
      await tx.canteenOrderItem.createMany({ data: lines.map((line) => ({ ...line, orderId: created.id })) });
      await audit(tx, { ...actor(auth), action: 'canteen.order', targetType: 'canteen_order', targetId: created.id });
      return created;
    });
  }

  /** The person who ordered may withdraw while the order has not been prepared. */
  @Roles('TEACHER', 'STUDENT')
  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Auth() auth: AuthContext, @Param('id', { schema: id }) orderId: string) {
    return this.db.run(tenant(auth), (tx) => this.move(tx, auth, orderId, ['PENDING'], 'CANCELLED', { userId: auth.userId }));
  }

  @Roles(...ADMIN)
  @Post(':id/status')
  @HttpCode(200)
  setStatus(@Auth() auth: AuthContext, @Param('id', { schema: id }) orderId: string, @Body({ schema: moveSchema }) body: z.infer<typeof moveSchema>) {
    return this.db.run(tenant(auth), (tx) => this.move(tx, auth, orderId, FROM[body.status], body.status));
  }

  private async move(tx: Tx, auth: AuthContext, orderId: string, from: OrderStatus[], to: OrderStatus, own: { userId?: string } = {}) {
    const { count } = await tx.canteenOrder.updateMany({
      where: { ...own, ...wholeSchool(auth), id: orderId, status: { in: from } }, data: { status: to },
    });
    if (!count) throw new NotFoundException('Pesanan tidak ditemukan atau statusnya sudah berubah.');
    if (to === 'CANCELLED') {
      // The portions go back on the menu. Entries without a stock figure, or menus deleted since, are left alone.
      const lines = await tx.canteenOrderItem.findMany({ where: { schoolId: tenant(auth).schoolId, orderId }, select: { itemId: true, quantity: true } });
      for (const line of lines) {
        if (!line.itemId) continue;
        await tx.canteenItem.updateMany({ where: { schoolId: tenant(auth).schoolId, id: line.itemId, stock: { not: null } }, data: { stock: { increment: line.quantity } } });
      }
    }
    await audit(tx, { ...actor(auth), action: `canteen.${to.toLowerCase()}`, targetType: 'canteen_order', targetId: orderId });
    return { updated: true };
  }
}
