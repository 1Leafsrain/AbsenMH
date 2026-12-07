'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { Field, Form, Panel, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';

interface MfaStatus {
  enabled: boolean;
  setupStarted: boolean;
  required: boolean;
  recoveryCodesLeft: number;
}

/** Group the key in fours so it is easy to type into an authenticator app. */
const spaced = (secret: string) => secret.replace(/(.{4})/g, '$1 ').trim();

export function MfaPanel() {
  const { me } = useSession();
  const status = useApi<MfaStatus>('/auth/mfa');
  const [setup, setSetup] = useState<{ secret: string; uri: string }>();
  const [codes, setCodes] = useState<string[]>();
  const [copied, setCopied] = useState(false);

  const done = (list: string[]) => {
    setSetup(undefined);
    setCodes(list);
    status.reload();
  };

  return (
    <Panel title="Verifikasi dua langkah (aplikasi autentikator)">
      <Status loading={status.loading} error={status.error} />
      {me.mfaSetupRequired && (
        <p role="alert" className="mb-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
          Admin wajib mengaktifkan verifikasi dua langkah. Menu lain terbuka setelah ini aktif.
        </p>
      )}
      {codes && (
        <div className="mb-4 grid gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
          <p className="font-semibold">Simpan kode pemulihan ini sekarang. Kode hanya ditampilkan sekali.</p>
          <p className="text-muted-foreground">Tiap kode bisa dipakai sekali bila ponsel hilang. Simpan di tempat aman, bukan di ponsel yang sama.</p>
          <ul className="grid grid-cols-2 gap-1 font-mono text-base sm:grid-cols-4">{codes.map((code) => <li key={code}>{code}</li>)}</ul>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(codes.join('\n'));
                setCopied(true);
              }}
            >
              {copied ? 'Tersalin' : 'Salin semua'}
            </Button>
            <Button type="button" size="sm" onClick={() => (me.mfaSetupRequired ? window.location.assign('/dashboard') : setCodes(undefined))}>
              {me.mfaSetupRequired ? 'Sudah saya simpan, lanjut' : 'Sudah saya simpan'}
            </Button>
          </div>
        </div>
      )}

      {status.data && !status.data.enabled && !setup && (
        <div className="grid gap-2 text-sm">
          <p>
            Selain kata sandi, masuk meminta 6 angka dari aplikasi autentikator di ponsel (Google Authenticator, Microsoft Authenticator, Authy, dan sejenisnya).
          </p>
          <Button
            type="button"
            className="w-fit"
            onClick={async () => setSetup((await api<{ secret: string; uri: string }>('/auth/mfa/setup', { method: 'POST', body: {} })).data)}
          >
            Mulai pengaturan
          </Button>
        </div>
      )}

      {setup && (
        <div className="grid gap-3 text-sm">
          <ol className="grid list-decimal gap-1 pl-5">
            <li>Di aplikasi autentikator pilih tambah akun, lalu masukkan kunci pengaturan ini secara manual (jenis: berbasis waktu).</li>
            <li>Masukkan 6 angka yang muncul di aplikasi untuk memastikan sudah cocok.</li>
          </ol>
          <p className="rounded-lg bg-muted p-3 font-mono text-base tracking-wider break-all select-all">{spaced(setup.secret)}</p>
          <p className="text-xs text-muted-foreground">
            Di ponsel, <a className="text-primary underline underline-offset-2" href={setup.uri}>buka langsung di aplikasi</a> jika tersedia. Kunci ini rahasia: jangan dibagikan.
          </p>
          <Form
            submit="Aktifkan"
            onSubmit={async ({ code }) => done((await api<{ recoveryCodes: string[] }>('/auth/mfa/enable', { method: 'POST', body: { code } })).data.recoveryCodes)}
          >
            <Field label="Kode 6 angka" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
          </Form>
        </div>
      )}

      {status.data?.enabled && (
        <div className="grid gap-4 text-sm">
          <p className="flex flex-wrap items-center gap-2">
            <Badge>Aktif</Badge>
            <span>{status.data.recoveryCodesLeft} kode pemulihan tersisa.</span>
          </p>
          <div className="grid gap-2">
            <h3 className="font-semibold">Buat kode pemulihan baru</h3>
            <Form
              submit="Buat ulang kode"
              onSubmit={async (values) => done((await api<{ recoveryCodes: string[] }>('/auth/mfa/recovery-codes', { method: 'POST', body: values })).data.recoveryCodes)}
            >
              <Field label="Kata sandi" name="password" type="password" autoComplete="current-password" required />
              <Field label="Kode dari aplikasi" name="code" autoComplete="one-time-code" maxLength={20} required />
            </Form>
          </div>
          {status.data.required ? (
            <p className="text-muted-foreground">Verifikasi dua langkah wajib untuk administrator, jadi tidak bisa dimatikan.</p>
          ) : (
            <div className="grid gap-2">
              <h3 className="font-semibold">Matikan verifikasi dua langkah</h3>
              <Form
                submit="Matikan"
                onSubmit={async (values) => {
                  await api('/auth/mfa/disable', { method: 'POST', body: values });
                  setCodes(undefined);
                  status.reload();
                }}
              >
                <Field label="Kata sandi" name="password" type="password" autoComplete="current-password" required />
                <Field label="Kode dari aplikasi" name="code" autoComplete="one-time-code" maxLength={20} required />
              </Form>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
