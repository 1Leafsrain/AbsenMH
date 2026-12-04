'use client';

import { Field, Form, PageTitle, Panel, Status } from '@/components/ui-kit';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';
import { type AuditRow, auditLabel } from '@/lib/audit-labels';
import type { School } from '@/lib/types';

export default function SchoolPage() {
  const school = useApi<School>('/school/profile');
  const logs = useApi<AuditRow[]>('/school/audit-logs');
  if (!school.data) return <Status loading={school.loading} error={school.error} />;
  return (
    <>
      <PageTitle title={school.data.name} description={`Kode ${school.data.code}`} />
      <Panel title="Profil sekolah">
        <Form
          submit="Simpan profil"
          onSubmit={async (values) => {
            await api('/school/profile', { method: 'PATCH', body: values });
            window.location.reload();
          }}
        >
          <Field label="Nama" name="name" defaultValue={school.data.name} required />
          <Field label="Alamat" name="address" defaultValue={school.data.address ?? ''} />
          <div className="sm:col-span-2">
            <Field label="Motto (tampil di banner dashboard)" name="motto" maxLength={200} defaultValue={school.data.motto ?? ''} />
          </div>
        </Form>
      </Panel>
      <Panel title="Log aktivitas (100 terakhir)">
        <Status loading={logs.loading} error={logs.error} empty={logs.data?.length === 0 ? 'Belum ada aktivitas.' : undefined} />
        {!!logs.data?.length && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Waktu</TableHead>
                <TableHead>Aksi</TableHead>
                <TableHead>Hasil</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.data.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{new Date(row.createdAt).toLocaleString('id-ID')}</TableCell>
                  <TableCell>{auditLabel(row.action)}</TableCell>
                  <TableCell>{row.result === 'success' ? 'Berhasil' : 'Gagal'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
    </>
  );
}
