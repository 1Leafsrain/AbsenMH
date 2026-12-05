// A list/create/replace/delete controller for plain school records. Anything with a workflow of its own
// gets a hand-written controller instead.
import { Body, ConflictException, Controller, Delete, Get, NotFoundException, Param, Post, Put, Query, type Type } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { Page } from '../common/http.js';
import { day, schoolNow } from '../common/school-time.js';
import { id } from '../common/schemas.js';
import { claimFile, releaseFiles } from '../files/files.js';
import { Db, type Tx } from '../database/db.js';
import { Prisma, type Role } from '../generated/prisma/client.js';
import { wholeSchool } from './scopes.js';

type Data = Record<string, unknown>;
type Where = Record<string, unknown>;

export interface Resource {
  path: string;
  /** Prisma delegate name. The table needs a unique (school_id, id). */
  model: Uncapitalize<Prisma.ModelName>;
  read: Role[];
  write: Role[];
  schema: z.ZodType<Data>;
  orderBy: Data[];
  /** Date columns, exchanged as YYYY-MM-DD. */
  dates?: string[];
  /** Nullable columns: leaving one out when writing empties it. */
  optional?: string[];
  /** Columns that point to an uploaded attachment. */
  files?: string[];
  filters?: Record<string, { schema: z.ZodType; where: (value: any) => Where }>;
  /** Record-level read scope. Default: the whole school. */
  visible?: (auth: AuthContext) => Where;
  /** Record-level write scope. Default: the whole school. */
  editable?: (auth: AuthContext) => Where;
  select?: (auth: AuthContext) => Data;
  view?: (row: any, context: { auth: AuthContext; today: Date }) => Data;
  /** Columns set by the server when a row is created. */
  onCreate?: (auth: AuthContext) => Data;
  /** Checks that need the database. */
  check?: (tx: Tx, auth: AuthContext, input: any, existingId?: string) => Promise<void>;
}

/** Turns Date values back into calendar dates for the response. */
export function plain(row: Data, dates: string[] = []): Data {
  const result = { ...row };
  for (const key of dates) if (result[key] instanceof Date) result[key] = day(result[key] as Date);
  return result;
}

export function resourceController(resource: Resource): Type<unknown> {
  const { path, model, dates = [], optional = [], files = [], filters = {} } = resource;
  const listSchema = z.strictObject({
    cursor: id.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(100),
    ...Object.fromEntries(Object.entries(filters).map(([key, filter]) => [key, filter.schema.optional()])),
  }) as z.ZodType<Record<string, any>>;

  const table = (tx: Tx) => (tx as any)[model];
  const visible = (auth: AuthContext) => resource.visible?.(auth) ?? wholeSchool(auth);
  const editable = (auth: AuthContext) => resource.editable?.(auth) ?? wholeSchool(auth);
  const selection = (auth: AuthContext) => (resource.select ? { select: resource.select(auth) } : {});
  const present = (row: Data, auth: AuthContext, today: Date) => {
    const shown = plain(row, dates);
    delete shown.schoolId;
    return resource.view ? resource.view(shown, { auth, today }) : shown;
  };

  function columns(input: Data) {
    const data: Data = { ...input };
    for (const key of optional) data[key] ??= null;
    for (const key of dates) if (typeof data[key] === 'string') data[key] = new Date(data[key] as string);
    return data;
  }

  async function mustEdit(tx: Tx, auth: AuthContext, rowId: string) {
    const found = await table(tx).findFirst({ where: { AND: [editable(auth), { id: rowId }] }, select: { id: true } });
    if (!found) throw new NotFoundException('Data tidak ditemukan.');
  }

  async function attached(tx: Tx, auth: AuthContext, rowId: string): Promise<Record<string, string | null>> {
    if (!files.length) return {};
    return table(tx).findFirst({
      where: { ...wholeSchool(auth), id: rowId },
      select: Object.fromEntries(files.map((column) => [column, true])),
    });
  }

  async function claim(tx: Tx, auth: AuthContext, body: Data, current: Record<string, string | null> = {}) {
    for (const column of files) {
      await claimFile(tx, auth, body[column] as string | undefined, 'ATTACHMENT', { current: current[column] });
    }
  }

  @Controller(path)
  class ResourceController {
    constructor(private readonly db: Db) {}

    @Roles(...resource.read)
    @Get()
    list(@Auth() auth: AuthContext, @Query({ schema: listSchema }) query: Record<string, any>) {
      const scope = tenant(auth);
      const { cursor, limit, ...chosen } = query;
      const narrowed = Object.entries(chosen)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => filters[key].where(value));
      return this.db.run(scope, async (tx) => {
        const { today } = await schoolNow(tx, scope.schoolId);
        const rows: Data[] = await table(tx).findMany({
          where: { AND: [visible(auth), ...narrowed] },
          orderBy: [...resource.orderBy, { id: 'asc' }],
          take: limit + 1,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          ...selection(auth),
        });
        const items = rows.slice(0, limit);
        return new Page(
          items.map((row) => present(row, auth, today)),
          rows.length > limit ? (items[items.length - 1].id as string) : null,
        );
      });
    }

    @Roles(...resource.write)
    @Post()
    create(@Auth() auth: AuthContext, @Body({ schema: resource.schema }) body: Data) {
      const scope = tenant(auth);
      return this.db.run(scope, async (tx) => {
        await resource.check?.(tx, auth, body);
        await claim(tx, auth, body);
        const { today } = await schoolNow(tx, scope.schoolId);
        const row = await table(tx).create({
          data: { ...columns(body), ...resource.onCreate?.(auth), schoolId: scope.schoolId },
          ...selection(auth),
        });
        await audit(tx, { ...actor(auth), action: `${path}.create`, targetType: model, targetId: row.id });
        return present(row, auth, today);
      });
    }

    @Roles(...resource.write)
    @Put(':id')
    replace(@Auth() auth: AuthContext, @Param('id', { schema: id }) rowId: string, @Body({ schema: resource.schema }) body: Data) {
      const scope = tenant(auth);
      return this.db.run(scope, async (tx) => {
        await mustEdit(tx, auth, rowId);
        await resource.check?.(tx, auth, body, rowId);
        const before = await attached(tx, auth, rowId);
        await claim(tx, auth, body, before);
        const { today } = await schoolNow(tx, scope.schoolId);
        const row = await table(tx).update({
          where: { schoolId_id: { schoolId: scope.schoolId, id: rowId } },
          data: columns(body),
          ...selection(auth),
        });
        await releaseFiles(tx, auth, Object.values(before));
        await audit(tx, { ...actor(auth), action: `${path}.update`, targetType: model, targetId: rowId });
        return present(row, auth, today);
      });
    }

    @Roles(...resource.write)
    @Delete(':id')
    async remove(@Auth() auth: AuthContext, @Param('id', { schema: id }) rowId: string) {
      const scope = tenant(auth);
      try {
        return await this.db.run(scope, async (tx) => {
          await mustEdit(tx, auth, rowId);
          const before = await attached(tx, auth, rowId);
          await table(tx).deleteMany({ where: { schoolId: scope.schoolId, id: rowId } });
          await releaseFiles(tx, auth, Object.values(before));
          await audit(tx, { ...actor(auth), action: `${path}.delete`, targetType: model, targetId: rowId });
          return { deleted: true };
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
          throw new ConflictException('Data masih dipakai di tempat lain sehingga tidak dapat dihapus.');
        }
        throw error;
      }
    }
  }
  Object.defineProperty(ResourceController, 'name', { value: `${model}ResourceController` });
  return ResourceController;
}
