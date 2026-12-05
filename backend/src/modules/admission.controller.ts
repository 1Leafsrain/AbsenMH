// The public admission form (PPDB). This is the one place without a session: the school comes from the code
// in the address, only schools that switched the form on answer, and nothing can be read back.
import { Body, Controller, Get, HttpException, NotFoundException, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { Public } from '../auth/context.js';
import type { ApiRequest } from '../common/http.js';
import { date, text } from '../common/schemas.js';
import { Db, type Tx } from '../database/db.js';

const codeSchema = z.string().trim().max(40).toUpperCase();
const applySchema = z.strictObject({
  fullName: text(),
  birthDate: date.refine((value) => value >= '1990-01-01' && value <= new Date().toISOString().slice(0, 10), 'Tanggal lahir tidak masuk akal.'),
  previousSchool: text(150).optional(),
  parentName: text(),
  parentPhone: z.string().trim().regex(/^\+?[0-9 -]{6,20}$/, 'Nomor telepon tidak valid.'),
  note: text(500).optional(),
  consent: z.literal(true, 'Persetujuan penggunaan data wajib dicentang.'),
});

/** A stop against flooding that the per-address limit cannot provide. */
const DAILY_LIMIT = 200;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => `PPDB-${Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')}`;

@Controller('public/schools/:code')
export class AdmissionController {
  constructor(private readonly db: Db) {}

  @Public()
  @Get('admission')
  async info(@Param('code', { schema: codeSchema }) code: string) {
    const school = await this.school(code);
    return this.db.run({ schoolId: school.id }, async (tx) => {
      const settings = await this.open(tx, school.id);
      return { schoolName: school.name, note: settings.ppdbNote };
    });
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post('applicants')
  async apply(@Param('code', { schema: codeSchema }) code: string, @Body({ schema: applySchema }) body: z.infer<typeof applySchema>) {
    const school = await this.school(code);
    const { consent: _consent, birthDate, ...data } = body;
    return this.db.run({ schoolId: school.id }, async (tx) => {
      await this.open(tx, school.id);
      const since = new Date(Date.now() - 86_400_000);
      const recent = await tx.applicant.count({ where: { schoolId: school.id, consentAt: { gte: since } } });
      if (recent >= DAILY_LIMIT) throw new HttpException('Pendaftaran online sedang penuh. Coba lagi besok.', 429);
      const created = await tx.applicant.create({
        data: { ...data, birthDate: new Date(birthDate), schoolId: school.id, registrationCode: newCode(), consentAt: new Date() },
        select: { id: true, registrationCode: true },
      });
      await audit(tx, { schoolId: school.id, action: 'applicant.public_register', targetType: 'applicant', targetId: created.id });
      return { registrationNumber: created.registrationCode };
    });
  }

  private async school(code: string) {
    const school = await this.db.global.school.findUnique({ where: { code }, select: { id: true, name: true, status: true } });
    if (school?.status !== 'ACTIVE') throw closed();
    return school;
  }

  private async open(tx: Tx, schoolId: string) {
    const settings = await tx.schoolSetting.findUnique({ where: { schoolId }, select: { ppdbOpen: true, ppdbNote: true } });
    if (!settings?.ppdbOpen) throw closed();
    return settings;
  }
}

/** The same answer for an unknown, suspended or closed school. */
const closed = () => new NotFoundException('Pendaftaran online tidak dibuka.');
