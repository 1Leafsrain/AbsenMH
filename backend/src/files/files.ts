// Uploaded files: what is accepted, who may attach one to a record, and who may read it.
import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '../auth/context.js';
import type { Tx } from '../database/db.js';
import type { FilePurpose, Prisma, Role } from '../generated/prisma/client.js';
import { audienceOf, materialsVisibleTo, roleOf, wholeSchool } from '../modules/scopes.js';
import { studentsVisibleTo } from '../students/students.service.js';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const SCHOOL_QUOTA_BYTES = 500 * 1024 * 1024;
/** Everyone but administrators, so one account cannot use up the school's space. */
export const PERSON_QUOTA_BYTES = 50 * 1024 * 1024;
export const MAX_UNUSED_PER_PERSON = 10;

const IMAGES = ['image/png', 'image/jpeg', 'image/webp'];
const DOCUMENTS = ['application/pdf', 'text/plain', 'text/csv'];

const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  txt: 'text/plain',
  csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

export const ALLOWED: Record<FilePurpose, { roles: Role[]; types: string[] }> = {
  STUDENT_PHOTO: { roles: ['SCHOOL_ADMIN'], types: IMAGES },
  ATTACHMENT: { roles: ['SCHOOL_ADMIN', 'TEACHER'], types: Object.values(TYPES) },
  SUBMISSION: { roles: ['STUDENT'], types: Object.values(TYPES) },
  PAYMENT_PROOF: { roles: ['STUDENT', 'GUARDIAN'], types: [...IMAGES, 'application/pdf'] },
  // A doctor's note or letter; it can reveal a child's health, so only the people who handle the notice read it.
  LEAVE_NOTE: { roles: ['SCHOOL_ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN'], types: [...IMAGES, 'application/pdf'] },
};

export const isImage = (mime: string) => IMAGES.includes(mime);

function signatureMatches(content: Buffer, mime: string) {
  const starts = (...bytes: number[]) => bytes.every((byte, index) => content[index] === byte);
  if (mime === 'application/pdf') return starts(0x25, 0x50, 0x44, 0x46, 0x2d);
  if (mime === 'image/png') return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (mime === 'image/jpeg') return starts(0xff, 0xd8, 0xff);
  if (mime === 'image/webp') {
    return content.subarray(0, 4).toString('latin1') === 'RIFF' && content.subarray(8, 12).toString('latin1') === 'WEBP';
  }
  if (DOCUMENTS.includes(mime)) return !content.includes(0);
  return starts(0x50, 0x4b, 0x03, 0x04); // Office documents are ZIP containers.
}

/**
 * The type follows the extension and the content must agree with it, so a file is never saved under a name
 * that would make the reader's computer treat it as something else. The client's Content-Type is ignored.
 */
export function detectType(content: Buffer, name: string): string | null {
  const mime = TYPES[name.toLowerCase().split('.').pop() ?? ''];
  return mime && signatureMatches(content, mime) ? mime : null;
}

export const fileInfo = { select: { id: true, name: true, mime: true, size: true } } as const;

/** Matches files that no record points to. */
export const unused = {
  studentPhotos: { none: {} },
  materials: { none: {} },
  books: { none: {} },
  archiveDocuments: { none: {} },
  announcementImages: { none: {} },
  announcementDocuments: { none: {} },
  eventImages: { none: {} },
  eventDocuments: { none: {} },
  submissions: { none: {} },
  paymentProofs: { none: {} },
  leaveNotes: { none: {} },
} satisfies Prisma.StoredFileWhereInput;

/**
 * Checks that a record may point to this file: right school and purpose, and uploaded by the caller
 * (administrators may attach any). A file the record already holds is left alone.
 */
export async function claimFile(
  tx: Tx,
  auth: AuthContext,
  fileId: string | null | undefined,
  purpose: FilePurpose,
  options: { current?: string | null; image?: boolean } = {},
) {
  if (!fileId || fileId === options.current) return;
  const own = roleOf(auth) === 'SCHOOL_ADMIN' ? {} : { ownerUserId: auth.userId };
  const file = await tx.storedFile.findFirst({
    where: { ...wholeSchool(auth), ...own, id: fileId, purpose },
    select: { mime: true },
  });
  if (!file) throw new NotFoundException('Berkas tidak ditemukan.');
  if (options.image && !isImage(file.mime)) throw new BadRequestException('Berkas harus berupa gambar PNG, JPEG, atau WEBP.');
}

/** Deletes the given files if nothing points to them any more. */
export async function releaseFiles(tx: Tx, auth: AuthContext, ids: (string | null | undefined)[]) {
  const chosen = ids.filter((value): value is string => !!value);
  if (chosen.length) await tx.storedFile.deleteMany({ where: { ...wholeSchool(auth), ...unused, id: { in: chosen } } });
}

/** Reading follows the records that point to the file; administrators and the uploader may always read. */
export async function canRead(tx: Tx, auth: AuthContext, file: { id: string; purpose: FilePurpose; ownerUserId: string }) {
  const role = roleOf(auth);
  if (role === 'SCHOOL_ADMIN' || file.ownerUserId === auth.userId) return true;
  const school = wholeSchool(auth);
  const fileId = file.id;
  switch (file.purpose) {
    case 'STUDENT_PHOTO':
      return (await tx.student.count({ where: { AND: [studentsVisibleTo(auth), { photoFileId: fileId }] } })) > 0;
    case 'ATTACHMENT': {
      if (await tx.material.count({ where: { AND: [materialsVisibleTo(auth), { fileId }] } })) return true;
      if (await tx.book.count({ where: { ...school, fileId } })) return true;
      const shared = { ...school, ...audienceOf(auth), OR: [{ imageFileId: fileId }, { attachmentFileId: fileId }] };
      return (await tx.announcement.count({ where: shared })) > 0 || (await tx.agendaEvent.count({ where: shared })) > 0;
    }
    case 'SUBMISSION': {
      const mine =
        role === 'TEACHER'
          ? { material: { authorUserId: auth.userId } }
          : { student: studentsVisibleTo(auth) };
      return (await tx.submission.count({ where: { ...school, ...mine, fileId } })) > 0;
    }
    case 'PAYMENT_PROOF':
      if (role === 'TEACHER') return false;
      return (await tx.paymentConfirmation.count({ where: { ...school, fileId, bill: { student: studentsVisibleTo(auth) } } })) > 0;
    case 'LEAVE_NOTE':
      return (await tx.leaveRequest.count({ where: { ...school, fileId, student: studentsVisibleTo(auth) } })) > 0;
  }
}
