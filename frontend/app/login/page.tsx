'use client';

import { Field, Form, Panel } from '@/components/ui-kit';
import { api } from '@/lib/api';

export default function LoginPage() {
  async function login(values: Record<string, string>) {
    await api('/auth/login', { method: 'POST', body: values });
    window.location.assign('/dashboard');
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sistem Informasi Sekolah</h1>
        <p className="text-sm text-muted-foreground">Masuk untuk melanjutkan.</p>
      </div>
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
