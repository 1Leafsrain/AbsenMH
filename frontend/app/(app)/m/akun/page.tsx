'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { MfaPanel } from '@/components/mfa-panel';
import { Field, Form, PageTitle, Panel } from '@/components/ui-kit';
import { api } from '@/lib/api';

export default function Account() {
  const { me } = useSession();
  const [saved, setSaved] = useState(false);
  return (
    <>
      <PageTitle title="Pengaturan Akun" description={`${me.fullName} | ${me.email}`} />
      <MfaPanel />
      <Panel title="Ganti kata sandi">
        <Form
          submit="Ganti kata sandi"
          onSubmit={async ({ currentPassword, newPassword, repeat }) => {
            setSaved(false);
            if (newPassword !== repeat) throw new Error('Pengulangan kata sandi baru tidak sama.');
            await api('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } });
            setSaved(true);
          }}
        >
          <Field label="Kata sandi saat ini" name="currentPassword" type="password" autoComplete="current-password" required />
          <Field label="Kata sandi baru (minimal 10 karakter)" name="newPassword" type="password" autoComplete="new-password" minLength={10} required />
          <Field label="Ulangi kata sandi baru" name="repeat" type="password" autoComplete="new-password" minLength={10} required />
        </Form>
        {saved && <p role="status" className="mt-3 text-sm font-semibold text-green-700">Kata sandi sudah diganti. Sesi di perangkat lain diakhiri.</p>}
      </Panel>
    </>
  );
}
