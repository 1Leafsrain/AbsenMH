'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Banner } from '@/components/dashboard-ui';
import { Field, Form, Panel } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';

export default function LoginPage() {
  // Set when the password was right and the account also needs the code from its authenticator app.
  const [challenge, setChallenge] = useState<string>();

  async function login(values: Record<string, string>) {
    const { data } = await api<{ mfaRequired: boolean; challenge?: string }>('/auth/login', { method: 'POST', body: values });
    if (data.mfaRequired) setChallenge(data.challenge);
    else window.location.assign('/dashboard');
  }

  async function verify({ code }: Record<string, string>) {
    await api('/auth/mfa/verify', { method: 'POST', body: { challenge, code } });
    window.location.assign('/dashboard');
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-4 py-8">
      <Banner greeting="Selamat Datang di" name="Sistem Informasi Sekolah" />
      {challenge ? (
        <Panel title="Verifikasi dua langkah">
          <p className="mb-3 text-sm text-muted-foreground">
            Masukkan 6 angka dari aplikasi autentikator Anda. Kehilangan ponsel? Pakai salah satu kode pemulihan (bentuknya ABCDE-FGHIJ).
          </p>
          <Form submit="Verifikasi" onSubmit={verify}>
            <div className="grid gap-3 sm:col-span-2">
              <Field label="Kode" name="code" autoComplete="one-time-code" inputMode="text" maxLength={20} required autoFocus />
            </div>
          </Form>
          <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setChallenge(undefined)}>
            Masuk ulang
          </Button>
        </Panel>
      ) : (
        <Panel title="Masuk">
          <Form submit="Masuk" onSubmit={login}>
            <div className="grid gap-3 sm:col-span-2">
              <Field label="Email" name="email" type="email" autoComplete="username" required />
              <Field label="Kata sandi" name="password" type="password" autoComplete="current-password" required />
            </div>
          </Form>
          <p className="mt-3 text-sm">
            <Link href="/lupa-sandi" className="text-primary underline underline-offset-2">Lupa kata sandi?</Link>
          </p>
        </Panel>
      )}
    </main>
  );
}
