import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  PayloadTooLargeException,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { id } from '../common/schemas.js';
import { perSession } from '../common/throttle.js';
import { Db } from '../database/db.js';
import { EVERYONE, roleOf, wholeSchool } from '../modules/scopes.js';
import {
  ALLOWED,
  canRead,
  detectType,
  fileInfo,
  isImage,
  MAX_FILE_BYTES,
  MAX_UNUSED_PER_PERSON,
  PERSON_QUOTA_BYTES,
  SCHOOL_QUOTA_BYTES,
  unused,
} from './files.js';

const uploadSchema = z.strictObject({
  purpose: z.enum(['STUDENT_PHOTO', 'ATTACHMENT', 'SUBMISSION', 'PAYMENT_PROOF', 'LEAVE_NOTE']),
  // Control characters, quotes and path separators have no place in a download name.
  name: z.string().trim().min(1).max(150).transform((value) => value.replace(/[\u0000-\u001f\u007f"\\/]/g, '_')),
});

const tooLarge = () => new PayloadTooLargeException('Ukuran berkas maksimal 5 MB.');

/** Read only after the caller has been authenticated, so strangers cannot make the server buffer uploads. */
async function readBody(request: Request) {
  if (!request.is('application/octet-stream')) throw new BadRequestException('Kirim berkas sebagai application/octet-stream.');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    // Anything past the limit is thrown away but still read, so the sender receives the explanation instead
    // of a dropped connection. A sender that goes on far beyond it is cut off.
    if (size <= MAX_FILE_BYTES) chunks.push(chunk as Buffer);
    else if (size > MAX_FILE_BYTES * 4) break;
  }
  if (size > MAX_FILE_BYTES) throw tooLarge();
  if (!size) throw new BadRequestException('Berkas kosong.');
  return Buffer.concat(chunks);
}

@Controller('files')
export class FilesController {
  constructor(private readonly db: Db) {}

  @Roles(...EVERYONE)
  @Throttle(perSession(20))
  @Post()
  async upload(@Auth() auth: AuthContext, @Query({ schema: uploadSchema }) query: z.infer<typeof uploadSchema>, @Req() request: Request) {
    const scope = tenant(auth);
    const rule = ALLOWED[query.purpose];
    if (!rule.roles.includes(roleOf(auth))) throw new ForbiddenException('Anda tidak boleh mengunggah berkas jenis ini.');
    const content = await readBody(request);
    const mime = detectType(content, query.name);
    if (!mime || !rule.types.includes(mime)) {
      throw new BadRequestException('Jenis berkas tidak didukung atau isinya tidak sesuai dengan namanya.');
    }
    return this.db.run(scope, async (tx) => {
      const school = wholeSchool(auth);
      // Uploads that were never saved on a record are cleared after a day.
      await tx.storedFile.deleteMany({ where: { ...school, ...unused, createdAt: { lt: new Date(Date.now() - 86_400_000) } } });
      const total = await tx.storedFile.aggregate({ where: school, _sum: { size: true } });
      if ((total._sum.size ?? 0) + content.length > SCHOOL_QUOTA_BYTES) throw new ConflictException('Ruang berkas sekolah sudah penuh.');
      if (roleOf(auth) !== 'SCHOOL_ADMIN') {
        const own = { ...school, ownerUserId: auth.userId };
        const used = await tx.storedFile.aggregate({ where: own, _sum: { size: true } });
        if ((used._sum.size ?? 0) + content.length > PERSON_QUOTA_BYTES) throw new ConflictException('Ruang berkas Anda sudah penuh.');
        if ((await tx.storedFile.count({ where: { ...own, ...unused } })) >= MAX_UNUSED_PER_PERSON) {
          throw new ConflictException('Terlalu banyak unggahan yang belum disimpan. Coba lagi besok.');
        }
      }
      const created = await tx.storedFile.create({
        data: {
          schoolId: scope.schoolId,
          purpose: query.purpose,
          name: query.name,
          mime,
          size: content.length,
          content: new Uint8Array(content),
          ownerUserId: auth.userId,
        },
        ...fileInfo,
      });
      await audit(tx, { ...actor(auth), action: 'file.upload', targetType: 'file', targetId: created.id });
      return created;
    });
  }

  @Roles(...EVERYONE)
  @Get(':id')
  async download(@Auth() auth: AuthContext, @Param('id', { schema: id }) fileId: string, @Res() response: Response) {
    const file = await this.db.run(tenant(auth), async (tx) => {
      const found = await tx.storedFile.findFirst({
        where: { ...wholeSchool(auth), id: fileId },
        select: { id: true, purpose: true, ownerUserId: true },
      });
      // The same answer for "missing" and "not yours", so ids cannot be probed.
      if (!found || !(await canRead(tx, auth, found))) throw new NotFoundException('Berkas tidak ditemukan.');
      if ((found.purpose === 'PAYMENT_PROOF' || found.purpose === 'LEAVE_NOTE') && found.ownerUserId !== auth.userId) {
        await audit(tx, { ...actor(auth), action: 'file.read', targetType: 'file', targetId: fileId });
      }
      return tx.storedFile.findFirstOrThrow({
        where: { ...wholeSchool(auth), id: fileId },
        select: { name: true, mime: true, content: true },
      });
    });
    const disposition = isImage(file.mime) ? 'inline' : 'attachment';
    const plain = file.name.replace(/[^\x20-\x7e]/g, '_');
    response.set({
      'Content-Type': file.mime,
      'Content-Disposition': `${disposition}; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    response.send(Buffer.from(file.content));
  }
}
