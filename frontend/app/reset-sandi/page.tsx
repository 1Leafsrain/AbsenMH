'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Banner } from '@/components/dashboard-ui';
import { Field, Form, Panel, Status } from '@/components/ui-kit';
import { api } from '@/lib/api';

export default function ResetPassword() {
  // The token comes from the address; it is read after load so the page needs no server rendering of it.
  const [token, setToken] = useState<string | null>();
  const [done, setDone] = useState(false);

  useEffect(() => {
    // Development runs effects twice; the second time the address no longer holds the token, so keep what was found.
    const found = new URLSearchParams(window.location.search).get('token');
    setToken((previous) => found ?? previous ?? null);
    // Keep the token out of the browser history and out of the Referer of anything this page loads.
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-4 py-8">
      <Banner greeting="Pemulihan akun" name="Kata sandi baru" />
      <Panel title="Pilih kata sandi baru">
        {token === undefined && <Status loading />}
        {token === null && <Status error="Tautan tidak lengkap. Buka tautan dari admin sekolah atau minta tautan baru." />}
        {token && !done && (
          <Form
            submit="Simpan kata sandi"
            onSubmit={async ({ newPassword, repeat }) => {
              if (newPassword !== repeat) throw new Error('Pengulangan kata sandi tidak sama.');
              await api('/auth/reset-password', { method: 'POST', body: { token, newPassword } });
              setDone(true);
            }}
          >
            <Field label="Kata sandi baru (minimal 10 karakter)" name="newPassword" type="password" autoComplete="new-password" minLength={10} required />
            <Field label="Ulangi kata sandi baru" name="repeat" type="password" autoComplete="new-password" minLength={10} required />
          </Form>
        )}
        {done && (
          <p role="status" className="text-sm font-semibold text-green-700">
            Kata sandi sudah diganti dan semua sesi lama diakhiri.{' '}
            <Link href="/login" className="text-primary underline underline-offset-2">Masuk sekarang</Link>
          </p>
        )}
        {!done && (
          <p className="mt-3 text-sm">
            <Link href="/login" className="text-primary underline underline-offset-2">Kembali ke halaman masuk</Link>
          </p>
        )}
      </Panel>
    </main>
  );
}
