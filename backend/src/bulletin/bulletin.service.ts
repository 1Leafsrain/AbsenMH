import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { audit } from '../audit/audit.js';
import { actor, type AuthContext, tenant } from '../auth/context.js';
import { Page } from '../common/http.js';
import { day, schoolNow } from '../common/school-time.js';
import { Db, type Tx } from '../database/db.js';
import { claimFile, fileInfo, releaseFiles } from '../files/files.js';
import type { Prisma } from '../generated/prisma/client.js';
import { audienceOf } from '../modules/scopes.js';
import type { AgendaInput, AnnouncementInput, ListAgenda, ListAnnouncements, NewAgendaInput } from './bulletin.schemas.js';
import { occurrences } from './recurrence.js';

const announcementView = {
  id: true,
  title: true,
  body: true,
  audience: true,
  important: true,
  createdAt: true,
  imageFileId: true,
  attachmentFileId: true,
  image: fileInfo,
  attachment: fileInfo,
} satisfies Prisma.AnnouncementSelect;

const eventView = {
  id: true,
  title: true,
  description: true,
  location: true,
  category: true,
  audience: true,
  startDate: true,
  endDate: true,
  startTime: true,
  endTime: true,
  seriesId: true,
  remindDays: true,
  imageFileId: true,
  attachmentFileId: true,
  image: fileInfo,
  attachment: fileInfo,
} satisfies Prisma.AgendaEventSelect;

const toEvent = ({ startDate, endDate, ...event }: Prisma.AgendaEventGetPayload<{ select: typeof eventView }>) => ({
  ...event,
  startDate: day(startDate),
  endDate: day(endDate),
});

function eventData({ startDate, endDate, ...input }: AgendaInput) {
  return {
    ...input,
    description: input.description ?? null,
    location: input.location ?? null,
    startTime: input.startTime ?? null,
    endTime: input.endTime ?? null,
    remindDays: input.remindDays ?? null,
    imageFileId: input.imageFileId ?? null,
    attachmentFileId: input.attachmentFileId ?? null,
    startDate: new Date(startDate),
    endDate: new Date(endDate ?? startDate),
  };
}

/** Record-level scope: administrators see everything, others what is addressed to everyone or to their role. */
const visibleTo = (auth: AuthContext) => ({ schoolId: tenant(auth).schoolId, ...audienceOf(auth) });

type Attached = { imageFileId?: string | null; attachmentFileId?: string | null };

async function claim(tx: Tx, auth: AuthContext, input: Attached, current: Attached = {}) {
  await claimFile(tx, auth, input.imageFileId, 'ATTACHMENT', { current: current.imageFileId, image: true });
  await claimFile(tx, auth, input.attachmentFileId, 'ATTACHMENT', { current: current.attachmentFileId });
}

const filesOf = (rows: Attached[]) => rows.flatMap((row) => [row.imageFileId, row.attachmentFileId]);
const attachedIds = { imageFileId: true, attachmentFileId: true } as const;

const newest: Prisma.AnnouncementOrderByWithRelationInput[] = [{ createdAt: 'desc' }, { id: 'desc' }];
const soonest: Prisma.AgendaEventOrderByWithRelationInput[] = [{ startDate: 'asc' }, { startTime: 'asc' }, { id: 'asc' }];
const latest: Prisma.AgendaEventOrderByWithRelationInput[] = [{ startDate: 'desc' }, { id: 'desc' }];

function page<Row extends { id: string }, View>(rows: Row[], limit: number, view: (row: Row) => View) {
  const items = rows.slice(0, limit);
  return new Page(items.map(view), rows.length > limit ? items[items.length - 1].id : null);
}

const after = (cursor?: string): { cursor?: { id: string }; skip?: number } => (cursor ? { cursor: { id: cursor }, skip: 1 } : {});

@Injectable()
export class BulletinService {
  constructor(private readonly db: Db) {}

  /** Everything a dashboard needs, in one request. */
  overview(auth: AuthContext) {
    const scope = tenant(auth);
    const visible = visibleTo(auth);
    return this.db.run(scope, async (tx) => {
      const { today } = await schoolNow(tx, scope.schoolId);
      const monthAgo = new Date(today.getTime() - 30 * 86_400_000);
      const agendaToday = await tx.agendaEvent.count({
        where: { ...visible, startDate: { lte: today }, endDate: { gte: today } },
      });
      const recentAnnouncements = await tx.announcement.count({ where: { ...visible, createdAt: { gte: monthAgo } } });
      const announcements = await tx.announcement.findMany({ where: visible, select: announcementView, orderBy: newest, take: 3 });
      const important = await tx.announcement.findFirst({
        where: { ...visible, important: true },
        select: announcementView,
        orderBy: newest,
      });
      const agenda = await tx.agendaEvent.findMany({
        where: { ...visible, endDate: { gte: today } },
        select: eventView,
        orderBy: soonest,
        take: 3,
      });
      return { today: day(today), agendaToday, recentAnnouncements, announcements, important, agenda: agenda.map(toEvent) };
    });
  }

  announcements(auth: AuthContext, query: ListAnnouncements) {
    return this.db.run(tenant(auth), async (tx) => {
      const rows = await tx.announcement.findMany({
        where: visibleTo(auth),
        select: announcementView,
        orderBy: newest,
        take: query.limit + 1,
        ...after(query.cursor),
      });
      return page(rows, query.limit, (row) => row);
    });
  }

  createAnnouncement(auth: AuthContext, input: AnnouncementInput) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      await claim(tx, auth, input);
      const created = await tx.announcement.create({ data: { ...input, schoolId: scope.schoolId }, select: announcementView });
      await audit(tx, { ...actor(auth), action: 'announcement.create', targetType: 'announcement', targetId: created.id });
      return created;
    });
  }

  replaceAnnouncement(auth: AuthContext, announcementId: string, input: AnnouncementInput) {
    const scope = tenant(auth);
    const where = { schoolId_id: { schoolId: scope.schoolId, id: announcementId } };
    return this.db.run(scope, async (tx) => {
      const before = await tx.announcement.findUnique({ where, select: attachedIds });
      if (!before) throw new NotFoundException('Pengumuman tidak ditemukan.');
      await claim(tx, auth, input, before);
      const updated = await tx.announcement.update({
        where,
        data: { ...input, imageFileId: input.imageFileId ?? null, attachmentFileId: input.attachmentFileId ?? null },
        select: announcementView,
      });
      await releaseFiles(tx, auth, filesOf([before]));
      await audit(tx, { ...actor(auth), action: 'announcement.update', targetType: 'announcement', targetId: announcementId });
      return updated;
    });
  }

  removeAnnouncement(auth: AuthContext, announcementId: string) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const where = { schoolId: scope.schoolId, id: announcementId };
      const before = await tx.announcement.findMany({ where, select: attachedIds });
      const { count } = await tx.announcement.deleteMany({ where });
      if (!count) throw new NotFoundException('Pengumuman tidak ditemukan.');
      await releaseFiles(tx, auth, filesOf(before));
      await audit(tx, { ...actor(auth), action: 'announcement.delete', targetType: 'announcement', targetId: announcementId });
      return { deleted: true };
    });
  }

  agenda(auth: AuthContext, query: ListAgenda) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const { today } = await schoolNow(tx, scope.schoolId);
      const past = query.period === 'past';
      const rows = await tx.agendaEvent.findMany({
        where: { ...visibleTo(auth), category: query.category, endDate: past ? { lt: today } : { gte: today } },
        select: eventView,
        orderBy: past ? latest : soonest,
        take: query.limit + 1,
        ...after(query.cursor),
      });
      return page(rows, query.limit, toEvent);
    });
  }

  createEvent(auth: AuthContext, { repeat, repeatCount, ...input }: NewAgendaInput) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      await claim(tx, auth, input);
      const seriesId = repeat ? randomUUID() : null;
      const [first, ...rest] = repeat ? occurrences(input, repeat, repeatCount!) : [input];
      const created = await tx.agendaEvent.create({ data: { ...eventData(first), seriesId, schoolId: scope.schoolId }, select: eventView });
      if (rest.length) {
        await tx.agendaEvent.createMany({ data: rest.map((event) => ({ ...eventData(event), seriesId, schoolId: scope.schoolId })) });
      }
      await audit(tx, { ...actor(auth), action: 'agenda.create', targetType: 'agenda_event', targetId: created.id });
      return toEvent(created);
    });
  }

  replaceEvent(auth: AuthContext, eventId: string, input: AgendaInput) {
    const scope = tenant(auth);
    const where = { schoolId_id: { schoolId: scope.schoolId, id: eventId } };
    return this.db.run(scope, async (tx) => {
      const before = await tx.agendaEvent.findUnique({ where, select: attachedIds });
      if (!before) throw new NotFoundException('Agenda tidak ditemukan.');
      await claim(tx, auth, input, before);
      const updated = await tx.agendaEvent.update({ where, data: eventData(input), select: eventView });
      await releaseFiles(tx, auth, filesOf([before]));
      await audit(tx, { ...actor(auth), action: 'agenda.update', targetType: 'agenda_event', targetId: eventId });
      return toEvent(updated);
    });
  }

  /** With `series`, every occurrence created together with this one goes. */
  removeEvent(auth: AuthContext, eventId: string, series: boolean) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const found = await tx.agendaEvent.findFirst({ where: { schoolId, id: eventId }, select: { seriesId: true } });
      if (!found) throw new NotFoundException('Agenda tidak ditemukan.');
      const where = series && found.seriesId ? { schoolId, seriesId: found.seriesId } : { schoolId, id: eventId };
      const before = await tx.agendaEvent.findMany({ where, select: attachedIds });
      await tx.agendaEvent.deleteMany({ where });
      await releaseFiles(tx, auth, filesOf(before));
      await audit(tx, { ...actor(auth), action: 'agenda.delete', targetType: 'agenda_event', targetId: eventId });
      return { deleted: true };
    });
  }
}
