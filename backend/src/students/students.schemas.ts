import { z } from 'zod';
import { account, date, id, text } from '../common/schemas.js';

const status = z.enum(['ACTIVE', 'GRADUATED', 'TRANSFERRED', 'INACTIVE']);

export const listStudentsSchema = z.strictObject({
  q: z.string().trim().max(100).optional(),
  status: status.optional(),
  cursor: id.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export const createStudentSchema = z.strictObject({
  studentNumber: text(30),
  fullName: text(),
  birthDate: date.optional(),
  account: account.optional(),
});
export const updateStudentSchema = z.strictObject({
  studentNumber: text(30).optional(),
  fullName: text().optional(),
  birthDate: date.optional(),
  status: status.optional(),
});
export const createGuardianSchema = z.strictObject({
  guardianId: id.optional(),
  fullName: text().optional(),
  phone: z.string().trim().regex(/^\+?[0-9 -]{6,20}$/, 'Nomor telepon tidak valid.').optional(),
  relationship: z.enum(['FATHER', 'MOTHER', 'OTHER']),
  isPrimary: z.boolean().default(false),
  account: account.optional(),
});

export const photoSchema = z.strictObject({ fileId: id.nullable() });
/** Checked row by row in the service, so every problem is reported with its line number. */
export const importSchema = z.strictObject({
  rows: z
    .array(
      z.strictObject({
        studentNumber: z.string().trim().max(100),
        fullName: z.string().trim().max(300),
        birthDate: z.string().trim().max(30).optional(),
        className: z.string().trim().max(100).optional(),
      }),
    )
    .min(1)
    .max(500, 'Maksimal 500 baris per impor.'),
});

export type ImportStudents = z.infer<typeof importSchema>;
export type ListStudents = z.infer<typeof listStudentsSchema>;
export type CreateStudent = z.infer<typeof createStudentSchema>;
export type UpdateStudent = z.infer<typeof updateStudentSchema>;
export type CreateGuardian = z.infer<typeof createGuardianSchema>;
