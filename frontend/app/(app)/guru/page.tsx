'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { TeacherImport } from '@/components/teacher-import';
import { Field, Form, PageTitle, Panel, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';
import type { Teacher } from '@/lib/types';

export default function Teachers() {
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  if (!admin) return <Status error="Halaman ini hanya untuk admin sekolah." />;
  return <TeacherData />;
}

function TeacherData() {
  const { data, loading, error, reload } = useApi<Teacher[]>('/teachers');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const needle = query.trim().toLowerCase();
  const shown = (data ?? []).filter((row) => !needle || `${row.employeeNumber} ${row.fullName} ${row.email ?? ''}`.toLowerCase().includes(needle));

  return (
    <>
      <PageTitle
        title="Data Guru"
        description="Daftar guru sekolah, untuk akun login, wali kelas, dan (nanti) mata pelajaran serta ekstrakurikuler yang diampu. Absensi guru tidak dicatat di sini: kehadiran guru tercatat di sistem kedinasan."
      />
      <Panel title={data ? `${data.length} guru` : 'Daftar guru'}>
        <div className="grid gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="w-full max-w-80">
              <Field label="Cari NIP, nama, atau email" type="search" value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" />
            </div>
            <Link href="/m/wali-kelas" className="text-sm font-semibold text-primary hover:underline">Atur wali kelas</Link>
          </div>
          {message && <p role="status" className="text-sm font-medium text-green-800">{message}</p>}
          <Status loading={loading} error={error} empty={data?.length === 0 ? 'Belum ada guru. Tambahkan satu per satu atau impor dari Excel di bawah.' : undefined} />
          {data && data.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>NIP / nomor pegawai</TableHead>
                  <TableHead>Nama</TableHead>
                  <TableHead>Akun login</TableHead>
                  <TableHead>Wali kelas</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((teacher) =>
                  editing === teacher.id ? (
                    <EditRow
                      key={teacher.id}
                      teacher={teacher}
                      onCancel={() => setEditing(null)}
                      onSaved={(saved) => {
                        setEditing(null);
                        setMessage(`Data ${saved.fullName} disimpan.`);
                        reload();
                      }}
                    />
                  ) : (
                    <TableRow key={teacher.id}>
                      <TableCell className="font-mono text-xs">{teacher.employeeNumber}</TableCell>
                      <TableCell className="font-semibold">{teacher.fullName}</TableCell>
                      <TableCell>{teacher.email ?? <span className="text-muted-foreground">Tanpa akun</span>}</TableCell>
                      <TableCell>{teacher.homeroomOf?.length ? teacher.homeroomOf.join(', ') : <span className="text-muted-foreground">-</span>}</TableCell>
                      <TableCell className="text-right">
                        <Button type="button" size="sm" variant="outline" onClick={() => { setMessage(''); setEditing(teacher.id); }}>
                          Ubah
                        </Button>
                      </TableCell>
                    </TableRow>
                  ),
                )}
                {shown.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-muted-foreground">Tidak ada guru yang cocok dengan pencarian.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </Panel>
      <TeacherImport onImported={reload} />
      <Panel title="Tambah satu guru">
        <Form
          submit="Simpan guru"
          onSubmit={async ({ email, password, ...values }) => {
            if (!email !== !password) throw new Error('Isi email dan kata sandi bersamaan, atau kosongkan keduanya.');
            await api('/teachers', { method: 'POST', body: { ...values, ...(email ? { account: { email, password } } : {}) } });
            setMessage(`${values.fullName} ditambahkan.`);
            reload();
          }}
        >
          <Field label="NIP / nomor pegawai" name="employeeNumber" required maxLength={30} />
          <Field label="Nama lengkap" name="fullName" required maxLength={150} />
          <Field label="Email akun (opsional)" name="email" type="email" autoComplete="off" />
          <Field label="Kata sandi awal (min. 10)" name="password" type="password" autoComplete="new-password" minLength={10} />
        </Form>
      </Panel>
    </>
  );
}

function EditRow({ teacher, onCancel, onSaved }: { teacher: Teacher; onCancel: () => void; onSaved: (saved: Teacher) => void }) {
  const [employeeNumber, setEmployeeNumber] = useState(teacher.employeeNumber);
  const [fullName, setFullName] = useState(teacher.fullName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setBusy(true);
    setError('');
    try {
      const { data } = await api<Teacher>(`/teachers/${teacher.id}`, { method: 'PUT', body: { employeeNumber, fullName } });
      onSaved(data);
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  return (
    <TableRow>
      <TableCell>
        <Input aria-label="NIP / nomor pegawai" value={employeeNumber} maxLength={30} onChange={(event) => setEmployeeNumber(event.target.value)} />
      </TableCell>
      <TableCell>
        <Input aria-label="Nama lengkap" value={fullName} maxLength={150} onChange={(event) => setFullName(event.target.value)} />
        {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
      </TableCell>
      <TableCell>{teacher.email ?? <span className="text-muted-foreground">Tanpa akun</span>}</TableCell>
      <TableCell>{teacher.homeroomOf?.join(', ') || '-'}</TableCell>
      <TableCell className="text-right whitespace-nowrap">
        <Button type="button" size="sm" disabled={busy || !employeeNumber.trim() || !fullName.trim()} onClick={save}>
          {busy ? 'Menyimpan...' : 'Simpan'}
        </Button>{' '}
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onCancel}>
          Batal
        </Button>
      </TableCell>
    </TableRow>
  );
}
