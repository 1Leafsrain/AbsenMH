'use client';

import { Field, Form, PageTitle, Panel, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import { type School, statusLabel } from '@/lib/types';

export default function Platform() {
  const { data, loading, error, reload } = useApi<School[]>('/platform/schools');

  async function toggle(school: School) {
    const status = school.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    if (status === 'SUSPENDED' && !window.confirm(`Tangguhkan akses ${school.name}?`)) return;
    await api(`/platform/schools/${school.id}`, { method: 'PATCH', body: { status } });
    reload();
  }

  return (
    <>
      <PageTitle title="Daftar Sekolah" description="Khusus Super Admin." />
      <Status loading={loading} error={error} />
      <ul className="grid gap-2">
        {data?.map((school) => (
          <li key={school.id} className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3 shadow-sm">
            <span className="mr-auto">
              <b>{school.name}</b> <span className="text-sm text-muted-foreground">{school.code} · {statusLabel[school.status]}</span>
            </span>
            <Button variant="outline" onClick={() => toggle(school)}>
              {school.status === 'ACTIVE' ? 'Tangguhkan' : 'Aktifkan'}
            </Button>
          </li>
        ))}
      </ul>
      <Panel title="Daftarkan sekolah">
        <Form
          submit="Buat sekolah"
          onSubmit={async ({ code, name, adminName, email, password }) => {
            await api('/platform/schools', { method: 'POST', body: { code, name, admin: { fullName: adminName, email, password } } });
            reload();
          }}
        >
          <Field label="Kode sekolah" name="code" required maxLength={20} />
          <Field label="Nama sekolah" name="name" required />
          <Field label="Nama admin" name="adminName" required />
          <Field label="Email admin" name="email" type="email" autoComplete="off" required />
          <Field label="Kata sandi awal (min. 10)" name="password" type="password" autoComplete="new-password" minLength={10} required />
        </Form>
      </Panel>
    </>
  );
}
