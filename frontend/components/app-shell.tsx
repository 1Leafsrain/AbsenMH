'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/api';
import { type Me, type Membership, roleLabel } from '@/lib/types';
import { Status } from './ui-kit';

interface Session {
  me: Me;
  memberships: Membership[];
}
const SessionContext = createContext<Session | null>(null);

export function useSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession requires AppShell');
  return session;
}

export async function switchSchool(membershipId: string) {
  await api('/auth/switch-school', { method: 'POST', body: { membershipId } });
  // Full reload so nothing from the previous school stays in memory.
  window.location.assign('/dashboard');
}

/** Navigation is convenience only; the API enforces every permission. */
function linksFor(me: Me) {
  const links = [{ href: '/dashboard', label: 'Beranda' }];
  const role = me.membership?.role;
  if (role === 'SCHOOL_ADMIN' || role === 'TEACHER') {
    links.push({ href: '/siswa', label: 'Siswa' }, { href: '/kelas', label: 'Kelas' });
  }
  if (role === 'SCHOOL_ADMIN') links.push({ href: '/guru', label: 'Guru' }, { href: '/sekolah', label: 'Sekolah' });
  if (me.isPlatformAdmin) links.push({ href: '/platform', label: 'Daftar Sekolah' });
  return links;
}

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<Session>();
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api<Me>('/auth/me'), api<Membership[]>('/auth/memberships')]).then(
      ([me, memberships]) => setSession({ me: me.data, memberships: memberships.data }),
      (failure: Error) => {
        if (failure instanceof ApiError && failure.status === 401) router.replace('/login');
        else setError(failure.message);
      },
    );
  }, [router]);

  if (!session) {
    return (
      <main className="p-6">
        <Status loading={!error} error={error} />
      </main>
    );
  }
  const { me, memberships } = session;
  const links = linksFor(me);
  const allowed = links.some(({ href }) => pathname === href || pathname.startsWith(`${href}/`));

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    window.location.assign('/login');
  }

  return (
    <SessionContext.Provider value={session}>
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3">
          <div className="mr-auto">
            <p className="font-semibold">{me.membership?.schoolName ?? 'Sistem Informasi Sekolah'}</p>
            <p className="text-xs text-muted-foreground">
              {me.fullName} · {me.membership ? roleLabel[me.membership.role] : me.isPlatformAdmin ? 'Super Admin' : 'Pilih sekolah'}
            </p>
          </div>
          {memberships.length > 1 && (
            <select
              aria-label="Ganti sekolah atau peran"
              className="h-8 rounded-lg border border-input bg-background px-2 text-sm"
              value={me.membership?.id ?? ''}
              onChange={(event) => switchSchool(event.target.value)}
            >
              <option value="" disabled>Pilih sekolah</option>
              {memberships.map((item) => (
                <option key={item.id} value={item.id}>{item.schoolName} ({roleLabel[item.role]})</option>
              ))}
            </select>
          )}
          <Button variant="outline" onClick={logout}>Keluar</Button>
        </div>
        <nav aria-label="Menu utama" className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-2">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={pathname.startsWith(link.href) ? 'page' : undefined}
              className="rounded-md px-3 py-1.5 text-sm whitespace-nowrap hover:bg-muted aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-6">
        {allowed ? children : <Status error="Anda tidak memiliki akses ke halaman ini." />}
      </main>
    </SessionContext.Provider>
  );
}
