'use client';

import { Banner } from '@/components/dashboard-ui';
import { Field, Form, Panel } from '@/components/ui-kit';
import { api } from '@/lib/api';

export default function LoginPage() {
  async function login(values: Record<string, string>) {
    await api('/auth/login', { method: 'POST', body: values });
    window.location.assign('/dashboard');
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-4 py-8">
      <Banner greeting="Selamat Datang di" name="Sistem Informasi Sekolah" art={false} />
      <Panel title="Masuk">
        <Form submit="Masuk" onSubmit={login}>
          <div className="grid gap-3 sm:col-span-2">
            <Field label="Email" name="email" type="email" autoComplete="username" required />
            <Field label="Kata sandi" name="password" type="password" autoComplete="current-password" required />
          </div>
        </Form>
      </Panel>
    </main>
  );
}
