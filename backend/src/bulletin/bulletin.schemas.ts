import { z } from 'zod';
import { date, id, text } from '../common/schemas.js';

const audience = z.enum(['ALL', 'TEACHER', 'STUDENT', 'GUARDIAN']).default('ALL');
const category = z.enum(['ACTIVITY', 'MEETING', 'EXAM', 'HOLIDAY']);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Jam harus berformat JJ:MM.');
const limit = z.coerce.number().int().min(1).max(100);

export const announcementSchema = z.strictObject({
  title: text(120),
  body: text(2000),
  audience,
  important: z.boolean().default(false),
  imageFileId: id.optional(),
  attachmentFileId: id.optional(),
});

const eventFields = z.strictObject({
  title: text(120),
  description: text(1000).optional(),
  location: text(120).optional(),
  category,
  audience,
  startDate: date,
  endDate: date.optional(),
  startTime: time.optional(),
  endTime: time.optional(),
  remindDays: z.number().int().min(0).max(30).optional(),
  imageFileId: id.optional(),
  attachmentFileId: id.optional(),
});

const withEventRules = <Shape extends z.ZodType<z.infer<typeof eventFields>>>(schema: Shape) =>
  schema
    .refine((event) => !event.endDate || event.endDate >= event.startDate, {
      message: 'Tanggal selesai tidak boleh sebelum tanggal mulai.',
    })
    .refine((event) => !event.endTime || !!event.startTime, { message: 'Isi jam mulai terlebih dahulu.' })
    .refine((event) => !event.endTime || (event.endDate ?? event.startDate) > event.startDate || event.endTime > event.startTime!, {
      message: 'Jam selesai harus setelah jam mulai.',
    });

/** Replacing edits one occurrence. An omitted optional field is empty. */
export const agendaSchema = withEventRules(eventFields);

/** A repeating entry is written out as separate occurrences when it is created. */
export const newAgendaSchema = withEventRules(
  eventFields.extend({ repeat: z.enum(['WEEKLY', 'MONTHLY']).optional(), repeatCount: z.number().int().min(2).max(52).optional() }),
).refine((event) => !!event.repeat === !!event.repeatCount, { message: 'Isi pola pengulangan dan jumlah kejadiannya.' });

export const removeAgendaSchema = z.strictObject({ series: z.enum(['true', 'false']).optional() });

export const listAnnouncementsSchema = z.strictObject({ cursor: id.optional(), limit: limit.default(20) });
export const listAgendaSchema = z.strictObject({
  period: z.enum(['upcoming', 'past']).default('upcoming'),
  category: category.optional(),
  cursor: id.optional(),
  limit: limit.default(50),
});

export type AnnouncementInput = z.infer<typeof announcementSchema>;
export type AgendaInput = z.infer<typeof agendaSchema>;
export type NewAgendaInput = z.infer<typeof newAgendaSchema>;
export type ListAnnouncements = z.infer<typeof listAnnouncementsSchema>;
export type ListAgenda = z.infer<typeof listAgendaSchema>;
