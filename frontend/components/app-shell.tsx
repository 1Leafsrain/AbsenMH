'use client';

import { CalendarDays, LogOut, Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { type MenuSection, menuFor } from '@/lib/menu';
import { type Me, type Membership, roleLabel, type School } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SchoolLogo } from './school-logo';
import { Status } from './ui-kit';

interface Session {
  me: Me;
  memberships: Membership[];
  /** Profile of the active school; null for a platform account. */
  school: School | null;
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

async function logout() {
  await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
  window.location.assign('/login');
}

async function loadSession(): Promise<Session> {
  const [me, memberships] = await Promise.all([api<Me>('/auth/me'), api<Membership[]>('/auth/memberships')]);
  const school = me.data.membership ? (await api<School>('/school/profile')).data : null;
  return { me: me.data, memberships: memberships.data, school };
}

const pageTitle: Record<string, string> = {
  SCHOOL_ADMIN: 'Dashboard Server Utama',
  TEACHER: 'Dashboard Guru',
  STUDENT: 'Dashboard Siswa',
  GUARDIAN: 'Dashboard Orang Tua',
};

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<Session>();
  const [error, setError] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    loadSession().then(setSession, (failure: Error) => {
      if (failure instanceof ApiError && failure.status === 401) router.replace('/login');
      else setError(failure.message);
    });
  }, [router]);

  if (!session) {
    return (
      <main className="p-6">
        <Status loading={!error} error={error} />
      </main>
    );
  }
  const { me, memberships, school } = session;
  const role = me.membership?.role;
  const sections = menuFor(me);
  const links = sections.flatMap((section) => section.items).filter((item) => item.href);
  const allowed = links.some(({ href }) => pathname === href || pathname.startsWith(`${href}/`));
  const current = links.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`));
  const title = pathname === '/dashboard' ? (role ? pageTitle[role] : 'Dashboard') : (current?.label ?? 'Sistem Informasi Sekolah');
  const initials = me.fullName.split(' ').slice(0, 2).map((word) => word[0]).join('').toUpperCase();

  function toggleMenu() {
    if (window.matchMedia('(min-width: 1024px)').matches) setCollapsed((value) => !value);
    else setDrawer((value) => !value);
  }

  return (
    <SessionContext.Provider value={session}>
      <div className="flex min-h-screen">
        {drawer && <button type="button" aria-label="Tutup menu" className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setDrawer(false)} />}
        <aside
          className={cn(
            'fixed inset-y-0 left-0 z-40 w-64 shrink-0 flex-col bg-navy text-white lg:sticky lg:top-0 lg:h-screen',
            drawer ? 'flex' : 'hidden',
            collapsed ? 'lg:hidden' : 'lg:flex',
          )}
        >
          <div className="flex items-center gap-3 px-4 py-4">
            <SchoolLogo code={school?.code} />
            <p className="text-sm leading-tight font-bold">{school?.name ?? 'Sistem Informasi Sekolah'}</p>
          </div>
          <Sidebar sections={sections} pathname={pathname} gold={role === 'SCHOOL_ADMIN'} onNavigate={() => setDrawer(false)} />
          <div className="border-t border-white/15 p-3">
            <button
              type="button"
              onClick={logout}
              className="flex w-full items-center gap-3 rounded-full bg-red-700 px-4 py-2 text-sm font-medium hover:bg-red-600"
            >
              <LogOut aria-hidden className="size-4" /> Keluar
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex flex-wrap items-center gap-3 px-4 py-3 lg:px-6">
            <button type="button" aria-label="Buka atau tutup menu" onClick={toggleMenu} className="rounded-lg p-2 hover:bg-accent">
              <Menu aria-hidden className="size-6" />
            </button>
            <div className="mr-auto min-w-0">
              <p className="truncate text-lg leading-tight font-bold sm:text-xl">{title}</p>
              <p className="truncate text-xs text-muted-foreground">{school?.name ?? 'Platform'}</p>
            </div>
            <p className="hidden items-center gap-2 border-r pr-4 text-sm md:flex">
              <CalendarDays aria-hidden className="size-4" />
              {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
            <div className="flex items-center gap-2">
              <span aria-hidden className="grid size-9 place-items-center rounded-full bg-navy text-xs font-bold text-white">{initials}</span>
              <div className="hidden leading-tight sm:block">
                <p className="text-sm font-semibold">{me.fullName}</p>
                <p className="text-xs text-muted-foreground">{role ? roleLabel[role] : me.isPlatformAdmin ? 'Super Admin' : 'Pilih sekolah'}</p>
              </div>
            </div>
            {memberships.length > 1 && (
              <select
                aria-label="Ganti sekolah atau peran"
                className="h-8 w-full rounded-lg border border-input bg-card px-2 text-sm sm:w-auto"
                value={me.membership?.id ?? ''}
                onChange={(event) => switchSchool(event.target.value)}
              >
                <option value="" disabled>Pilih sekolah</option>
                {memberships.map((item) => (
                  <option key={item.id} value={item.id}>{item.schoolName} ({roleLabel[item.role]})</option>
                ))}
              </select>
            )}
          </header>
          <main className="grid content-start gap-4 px-4 pb-8 lg:px-6">
            {allowed ? children : <Status error="Anda tidak memiliki akses ke halaman ini." />}
          </main>
        </div>
      </div>
    </SessionContext.Provider>
  );
}

function Sidebar({
  sections,
  pathname,
  gold,
  onNavigate,
}: {
  sections: MenuSection[];
  pathname: string;
  gold: boolean;
  onNavigate: () => void;
}) {
  return (
    <nav aria-label="Menu utama" className="flex-1 overflow-y-auto px-3 pb-3 [scrollbar-color:rgb(255_255_255/0.3)_transparent] [scrollbar-width:thin]">
      {sections.map((section, index) => (
        <div key={section.title ?? index} className={cn(index > 0 && 'mt-3 border-t border-white/15 pt-3')}>
          {section.title && <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-white/70 uppercase">{section.title}</p>}
          <ul className="grid gap-0.5">
            {section.items.map(({ label, icon: Icon, href }) => {
              const active = !!href && (pathname === href || pathname.startsWith(`${href}/`));
              const row = 'flex items-center gap-3 rounded-full px-3 py-2 text-sm';
              return (
                <li key={label}>
                  {href ? (
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={cn(row, 'font-medium hover:bg-white/10', active && (gold ? 'bg-gold text-navy hover:bg-gold' : 'bg-primary hover:bg-primary'))}
                    >
                      <Icon aria-hidden className="size-4 shrink-0" />
                      {label}
                    </Link>
                  ) : (
                    <span aria-disabled="true" className={cn(row, 'text-white/55')}>
                      <Icon aria-hidden className="size-4 shrink-0" />
                      <span className="mr-auto">{label}</span>
                      <span className="rounded-full border border-white/25 px-1.5 text-[10px]">Segera</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
