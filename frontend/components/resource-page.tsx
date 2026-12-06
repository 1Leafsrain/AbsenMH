'use client';

import { ExternalLink } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useSession } from '@/components/app-shell';
import { FileField, FileLink } from '@/components/files';
import { ConfirmButton, Field, Form, PageTitle, Panel, Select, Status, TextArea } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import type { Options } from '@/lib/school';
import type { Me, Role } from '@/lib/types';

export interface FieldDef {
  name: string;
  label: string;
  type?: 'text' | 'textarea' | 'number' | 'date' | 'time' | 'url' | 'select' | 'file';
  options?: (readonly [string, string])[];
  /** Choices loaded from the school. */
  from?: keyof Options;
  /** How the text of the control becomes JSON. */
  parse?: 'number' | 'boolean';
  required?: boolean;
  max?: number;
  placeholder?: string;
}

export interface RowContext {
  me: Me;
  role: Role;
  canWrite: boolean;
  reload: () => void;
}

export interface ResourceDef {
  title: string;
  description: string;
  endpoint: string;
  query?: Record<string, string>;
  view: Role[];
  write: Role[];
  noun: string;
  fields: FieldDef[];
  /** Values the page sets itself. */
  fixed?: Record<string, unknown>;
  heading: (row: any) => string;
  badges?: (row: any) => (string | null | false | undefined)[];
  meta?: (row: any) => (string | null | false | undefined)[];
  body?: (row: any) => string | null | undefined;
  canEdit?: (row: any, context: RowContext) => boolean;
  extra?: (row: any, context: RowContext) => ReactNode;
  /** Shown above the list, for actions on the module as a whole. */
  header?: (context: RowContext) => ReactNode;
}

function toBody(fields: FieldDef[], values: Record<string, string>, fixed: Record<string, unknown> = {}) {
  const body: Record<string, unknown> = { ...values, ...fixed };
  for (const { name, parse } of fields) {
    if (values[name] === undefined) continue;
    // An empty optional number is "not set", not zero.
    if (parse === 'number') body[name] = values[name].trim() === '' ? null : Number(values[name]);
    if (parse === 'boolean') body[name] = values[name] === 'yes';
  }
  return body;
}

function Control({ field, row, options }: { field: FieldDef; row: any; options?: Options }) {
  const value: unknown = row?.[field.name];
  const initial = typeof value === 'boolean' ? (value ? 'yes' : 'no') : value === null || value === undefined ? undefined : String(value);
  const shared = { name: field.name, label: field.label, required: field.required };
  if (field.type === 'file') return <FileField {...shared} purpose="ATTACHMENT" current={row?.file} />;
  if (field.type === 'textarea') return <TextArea {...shared} maxLength={field.max} defaultValue={initial} />;
  if (field.type === 'select' || field.from) {
    const choices = field.from ? (options?.[field.from] ?? []).map((item) => [item.id, item.name] as const) : (field.options ?? []);
    return (
      // Remounts once the choices arrive, so the initial value can be applied.
      <Select key={choices.length} {...shared} defaultValue={initial ?? (field.required ? choices[0]?.[0] : '')}>
        {!field.required && <option value="">-</option>}
        {choices.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </Select>
    );
  }
  return (
    <Field
      {...shared}
      type={field.type ?? 'text'}
      maxLength={field.type === 'number' ? undefined : field.max}
      max={field.type === 'number' ? field.max : undefined}
      min={field.type === 'number' ? 0 : undefined}
      placeholder={field.placeholder}
      defaultValue={initial}
    />
  );
}

export function ResourcePage({ def }: { def: ResourceDef }) {
  const { me } = useSession();
  const role = me.membership?.role;
  const allowed = !!role && def.view.includes(role);
  const canWrite = !!role && def.write.includes(role);
  const [cursors, setCursors] = useState<string[]>([]);
  const [editing, setEditing] = useState<any>();
  const params = new URLSearchParams({ limit: '25', ...def.query });
  const cursor = cursors.at(-1);
  if (cursor) params.set('cursor', cursor);
  const { data, nextCursor, loading, error, reload } = useApi<any[]>(allowed ? `${def.endpoint}?${params}` : null);
  const options = useApi<Options>(canWrite && def.fields.some((field) => field.from) ? '/options' : null);

  if (!allowed) return <Status error="Anda tidak memiliki akses ke halaman ini." />;

  function refresh() {
    setCursors([]);
    reload();
  }
  const context: RowContext = { me, role, canWrite, reload: refresh };

  return (
    <>
      <PageTitle title={def.title} description={def.description} />
      {def.header?.(context)}
      {canWrite && (
        <Panel title={editing ? `Ubah ${def.noun}` : `Tambah ${def.noun}`}>
          <Status error={options.error} />
          <Form
            key={editing?.id ?? 'new'}
            submit={editing ? 'Simpan perubahan' : 'Simpan'}
            onSubmit={async (values) => {
              await api(editing ? `${def.endpoint}/${editing.id}` : def.endpoint, {
                method: editing ? 'PUT' : 'POST',
                body: toBody(def.fields, values, def.fixed),
              });
              setEditing(undefined);
              refresh();
            }}
          >
            {def.fields.map((field) => <Control key={field.name} field={field} row={editing} options={options.data} />)}
          </Form>
          {editing && <Button type="button" variant="ghost" className="mt-2" onClick={() => setEditing(undefined)}>Batal mengubah</Button>}
        </Panel>
      )}
      <Status loading={loading} error={error} empty={data?.length === 0 ? `Belum ada ${def.noun}.` : undefined} />
      <ul className="grid gap-3">
        {data?.map((row) => {
          const text = def.body?.(row);
          const editable = canWrite && (def.canEdit?.(row, context) ?? true);
          return (
            <li key={row.id} className="rounded-xl border bg-card p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="mr-auto font-bold break-words">{def.heading(row)}</h2>
                {def.badges?.(row).filter(Boolean).map((badge) => <Badge key={String(badge)} variant="secondary">{badge}</Badge>)}
              </div>
              {def.meta && <p className="text-sm text-muted-foreground break-words">{def.meta(row).filter(Boolean).join(' | ')}</p>}
              {text && <p className="mt-2 text-sm break-words whitespace-pre-line">{text}</p>}
              {row.linkUrl && (
                <a href={row.linkUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
                  Buka tautan <ExternalLink aria-hidden className="size-4" />
                </a>
              )}
              {row.file && (
                <p className="mt-2">
                  <FileLink id={row.file.id} name={row.file.name} />
                </p>
              )}
              {def.extra && <div className="mt-3">{def.extra(row, context)}</div>}
              {editable && (
                <div className="mt-2 flex flex-wrap justify-end gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => { setEditing(row); window.scrollTo({ top: 0 }); }}>Ubah</Button>
                  <ConfirmButton
                    label="Hapus"
                    onConfirm={async () => {
                      await api(`${def.endpoint}/${row.id}`, { method: 'DELETE' });
                      if (editing?.id === row.id) setEditing(undefined);
                      refresh();
                    }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {(cursors.length > 0 || nextCursor) && (
        <div className="flex gap-2">
          <Button variant="outline" disabled={!cursors.length} onClick={() => setCursors(cursors.slice(0, -1))}>Sebelumnya</Button>
          <Button variant="outline" disabled={!nextCursor} onClick={() => nextCursor && setCursors([...cursors, nextCursor])}>Berikutnya</Button>
        </div>
      )}
    </>
  );
}
