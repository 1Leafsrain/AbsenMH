'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { ConfirmButton, PageTitle, Panel, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, useApi } from '@/lib/api';
import { type Role, roleLabel } from '@/lib/types';

interface Account {
  membershipId: string;
  userId: string;
  email: string;
  fullName: string;
  role: Role;
  status: 'ACTIVE' | 'DISABLED';
  mfaEnabled: boolean;
}
interface Link {
  userId: string;
  name: string;
  url: string;
  expiresAt: string;
}

export default function AccountSecurity() {
  const { me } = useSession();
  const [search, setSearch] = useState('');
  const accounts = useApi<Account[]>(me.membership?.role === 'SCHOOL_ADMIN' ? `/accounts?limit=100${search ? `&q=${encodeURIComponent(search)}` : ''}` : null);
  const [link, setLink] = useState<Link>();
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState('');

  if (me.membership?.role !== 'SCHOOL_ADMIN') return <Status error="Halaman ini hanya untuk admin sekolah." />;

  return (
    <>
      <PageTitle title="Keamanan Akun" description="Bantu orang sekolah ini yang lupa kata sandi atau kehilangan ponsel autentikatornya. Setiap tindakan tercatat di log audit." />
      {link && (
        <div role="status" className="grid gap-2 rounded-xl border border-primary/40 bg-card p-4 text-sm">
          <p className="font-semibold">Tautan reset untuk {link.name}</p>
          <p className="break-all rounded-lg bg-muted p-2 font-mono text-xs select-all">{link.url}</p>
          <p className="text-muted-foreground">
            Berlaku sampai {new Date(link.expiresAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} dan hanya sekali pakai. Tautan ini tidak bisa ditampilkan lagi. Berikan langsung kepada orangnya, jangan lewat grup.
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              onClick={async () => {
                await navigator.clipboard.writeText(link.url);
                setCopied(true);
              }}
            >
              {copied ? 'Tersalin' : 'Salin tautan'}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setLink(undefined)}>Tutup</Button>
          </div>
        </div>
      )}
      {notice && <p role="status" className="text-sm font-semibold text-green-700">{notice}</p>}
      <Input type="search" aria-label="Cari nama atau email" placeholder="Cari nama atau email" className="bg-card" value={search} onChange={(event) => setSearch(event.target.value)} />
      <Status loading={accounts.loading} error={accounts.error} empty={accounts.data?.length === 0 ? 'Tidak ada akun.' : undefined} />
      <Panel title="Akun di sekolah ini">
        <ul className="grid gap-2 text-sm">
          {accounts.data?.map((account) => (
            <li key={account.membershipId} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border p-3">
              <span className="min-w-40 flex-1">
                <b>{account.fullName}</b>
                <br />
                <span className="text-muted-foreground">{account.email} · {roleLabel[account.role]}</span>
              </span>
              <Badge variant={account.mfaEnabled ? 'default' : 'secondary'}>{account.mfaEnabled ? '2 langkah aktif' : '2 langkah belum'}</Badge>
              {account.userId !== me.userId ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const { data } = await api<{ path: string; expiresAt: string }>(`/accounts/${account.userId}/reset-password-link`, { method: 'POST', body: {} });
                      setNotice('');
                      setCopied(false);
                      setLink({ userId: account.userId, name: account.fullName, url: `${window.location.origin}${data.path}`, expiresAt: data.expiresAt });
                    }}
                  >
                    Buat tautan reset
                  </Button>
                  {account.mfaEnabled && (
                    <ConfirmButton
                      label="Reset 2 langkah"
                      yes="Ya, reset"
                      onConfirm={async () => {
                        await api(`/accounts/${account.userId}/reset-mfa`, { method: 'POST', body: {} });
                        setNotice(`Verifikasi dua langkah ${account.fullName} dihapus dan semua sesinya diakhiri.`);
                        accounts.reload();
                      }}
                    />
                  )}
                </>
              ) : (
                <span className="text-xs text-muted-foreground">Akun Anda: lihat Pengaturan Akun</span>
              )}
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
