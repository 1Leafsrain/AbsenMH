import { Global, Injectable, Module, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { loadConfig } from '../config.js';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';

export type Tx = Prisma.TransactionClient;
export interface Scope {
  schoolId?: string;
  userId?: string;
}

/** Sets the Row-Level Security context for the current transaction only. */
export async function setScope(tx: Tx, scope: Scope): Promise<void> {
  await tx.$executeRaw`SELECT set_config('app.school_id', ${scope.schoolId ?? ''}, true),
                              set_config('app.user_id', ${scope.userId ?? ''}, true)`;
}

@Injectable()
export class Db implements OnModuleDestroy {
  private readonly client = new PrismaClient({
    adapter: new PrismaPg({ connectionString: loadConfig().databaseUrl }),
  });

  /** Global tables only (schools, users, sessions). Tenant tables return no rows here. */
  get global(): PrismaClient {
    return this.client;
  }

  /** The only supported way to read or write tenant data. */
  run<T>(scope: Scope, work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.client.$transaction(async (tx) => {
      await setScope(tx, scope);
      return work(tx);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}

@Global()
@Module({ providers: [Db], exports: [Db] })
export class DatabaseModule {}
