import { Controller, Get } from '@nestjs/common';
import { Public } from './auth/context.js';
import { Db } from './database/db.js';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly db: Db) {}

  @Get()
  async health() {
    await this.db.global.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}
