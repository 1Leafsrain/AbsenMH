'use client';

// Public admission form (PPDB): the only page that works without signing in.
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Field, Form, PageTitle, Panel, Status, TextArea } from '@/components/ui-kit';
import { api, useApi } from '@/lib/api';

export default function Admission() {
  const { code } = useParams<{ code: string }>();
  const path = `/public/schools/${encodeURIComponent(code)}`;
  const { data, loading, error } = useApi<{ schoolName: string; note: string | null }>(`${path}/admission`);
  const [number, setNumber] = useState('');

  return (
    <main className="mx-auto grid min-h-screen max-w-2xl content-start gap-4 px-4 py-8">
      {!data ? (
        <Status loading={loading} error={error} />
      ) : (
        <>
          <PageTitle title={`Pendaftaran Siswa Baru – ${data.schoolName}`} />
          {data.note && <p className="text-sm break-words whitespace-pre-line">{data.note}</p>}
          {number ? (
            <Panel title="Pendaftaran terkirim">
              <p className="text-sm">Catat nomor pendaftaran ini. Nomor tidak dikirim lewat pesan atau email.</p>
              <p className="mt-2 font-mono text-2xl font-bold tracking-widest">{number}</p>
              <p className="mt-2 text-sm text-muted-foreground">Petugas sekolah akan memeriksa data dan menghubungi orang tua atau wali.</p>
            </Panel>
          ) : (
            <Panel title="Data calon siswa">
              <Form
                submit="Kirim pendaftaran"
                onSubmit={async ({ consent, ...values }) => {
                  const { data: sent } = await api<{ registrationNumber: string }>(`${path}/applicants`, {
                    method: 'POST',
                    body: { ...values, consent: consent === 'on' },
                  });
                  setNumber(sent.registrationNumber);
                }}
              >
                <Field label="Nama lengkap calon siswa" name="fullName" required maxLength={150} />
                <Field label="Tanggal lahir" name="birthDate" type="date" required min="1990-01-01" />
                <Field label="Sekolah asal (opsional)" name="previousSchool" maxLength={150} />
                <Field label="Nama orang tua / wali" name="parentName" required maxLength={150} />
                <Field label="Nomor telepon orang tua / wali" name="parentPhone" type="tel" required maxLength={20} pattern="\+?[0-9 \-]{6,20}" />
                <TextArea label="Catatan (opsional)" name="note" maxLength={500} rows={3} />
                <label className="flex items-start gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" name="consent" required className="mt-1" />
                  <span>
                    Saya orang tua atau wali calon siswa, dan setuju data di atas disimpan serta digunakan {data.schoolName} untuk
                    proses penerimaan siswa baru.
                  </span>
                </label>
              </Form>
            </Panel>
          )}
        </>
      )}
    </main>
  );
}
