'use client';

import { Field, Form, PageTitle, Panel, Status } from '@/components/ui-kit';
import { api, useApi } from '@/lib/api';
import type { Teacher } from '@/lib/types';

export default function Teachers() {
  const { data, loading, error, reload } = useApi<Teacher[]>('/teachers');
  return (
    <>
      <PageTitle title="Guru" />
      <Panel title="Daftar guru">
        <Status loading={loading} error={error} empty={data?.length === 0 ? 'Belum ada guru.' : undefined} />
        <ul className="grid gap-1 text-sm">
          {data?.map((teacher) => <li key={teacher.id}>{teacher.employeeNumber} · {teacher.fullName}</li>)}
        </ul>
      </Panel>
      <Panel title="Tambah guru">
        <Form
          submit="Simpan guru"
          onSubmit={async ({ email, password, ...values }) => {
            if (!email !== !password) throw new Error('Isi email dan kata sandi bersamaan, atau kosongkan keduanya.');
            await api('/teachers', { method: 'POST', body: { ...values, ...(email ? { account: { email, password } } : {}) } });
            reload();
          }}
        >
          <Field label="Nomor pegawai" name="employeeNumber" required />
          <Field label="Nama lengkap" name="fullName" required />
          <Field label="Email akun (opsional)" name="email" type="email" autoComplete="off" />
          <Field label="Kata sandi awal (min. 10)" name="password" type="password" autoComplete="new-password" minLength={10} />
        </Form>
      </Panel>
    </>
  );
}
