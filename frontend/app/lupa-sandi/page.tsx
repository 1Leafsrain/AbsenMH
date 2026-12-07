'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Banner } from '@/components/dashboard-ui';
import { Field, Form, Panel } from '@/components/ui-kit';
import { api } from '@/lib/api';

export default function ForgotPassword() {
  const [sent, setSent] = useState(false);
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-4 py-8">
      <Banner greeting="Pemulihan akun" name="Lupa kata sandi" />
      <Panel title="Minta tautan reset">
        <p className="mb-3 text-sm text-muted-foreground">
          Sekolah ini belum memakai pengiriman email. Jika tautan tidak sampai, minta admin sekolah membuatkan tautan reset untuk Anda di menu Keamanan Akun.
        </p>
        <Form
          submit="Minta tautan"
          onSubmit={async (values) => {
            await api('/auth/forgot-password', { method: 'POST', body: values });
            setSent(true);
          }}
        >
          <div className="grid gap-3 sm:col-span-2">
            <Field label="Email akun" name="email" type="email" autoComplete="username" required />
          </div>
        </Form>
        {sent && (
          <p role="status" className="mt-3 text-sm font-semibold text-green-700">
            Permintaan diterima. Jika email itu terdaftar, tautan reset berlaku 30 menit.
          </p>
        )}
        <p className="mt-3 text-sm">
          <Link href="/login" className="text-primary underline underline-offset-2">Kembali ke halaman masuk</Link>
        </p>
      </Panel>
    </main>
  );
}
