'use client';

import { CalendarDays, ChevronDown, LogOut, Menu, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { api, ApiError, fileUrl } from '@/lib/api';
import { branding } from '@/lib/branding';
import { type Demo, demoFor } from '@/lib/demo';
import { accountLinks, allPages, type MenuSection, menuFor } from '@/lib/menu';
import { type Me, type Membership, type Role, roleLabel, type School, type Student } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SchoolLogo } from './school-logo';
import { Status } from './ui-kit';

interface Session {
  me: Me;
  memberships: Membership[];
  /** Profile of the active school; null for a platform account. */
  school: School | null;
  /** The signed-in student's own record. */
  student: Student | null;
  demo?: Demo;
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
  const role = me.data.membership?.role;
  // Until the second step is set up the API answers nothing else, so only the account page can be shown.
  if (me.data.mfaSetupRequired) return { me: me.data, memberships: memberships.data, school: null, student: null };
  const school = role ? (await api<School>('/school/profile')).data : null;
  const student = role === 'STUDENT' ? (await api<Student>('/me/student')).data : null;
  // There is no sample content for parents, so their screens never claim to show any.
  const demo = role === 'GUARDIAN' ? undefined : demoFor(school?.code);
  return { me: me.data, memberships: memberships.data, school, student, demo };
}

const pageTitle: Record<Role, string> = {
  SCHOOL_ADMIN: 'Dashboard Server Utama',
  TEACHER: 'Dashboard Guru',
  STUDENT: 'Dashboard Siswa',
  GUARDIAN: 'Dashboard Orang Tua',
};

/** Sizes follow the design reference, which differs slightly per role (1rem = 16px at 1600px wide). */
const looks = {
  SCHOOL_ADMIN: { width: 'w-[16.55rem]', head: 'pt-9 pb-6', stacked: false, active: 'rounded-full bg-gold text-navy', row: 'min-h-[2.5rem] py-1 text-[0.9rem]', logout: 'none' },
  TEACHER: { width: 'w-[14.3rem]', head: 'pt-8 pb-7', stacked: true, active: 'rounded-lg bg-[#1750b5]', row: 'min-h-[3.05rem] py-1 gap-5 text-sm', logout: 'plain' },
  STUDENT: { width: 'w-[15.45rem]', head: 'pt-9 pb-6', stacked: false, active: 'rounded-lg bg-[#1750b5]', row: 'min-h-[2.1rem] py-0.5 gap-3.5 text-[0.85rem]', logout: 'red' },
  GUARDIAN: { width: 'w-[15.45rem]', head: 'pt-9 pb-6', stacked: false, active: 'rounded-lg bg-[#1750b5]', row: 'min-h-[2.5rem] py-1 text-[0.9rem]', logout: 'red' },
} as const;
const platformLook = looks.GUARDIAN;

// "/m" is the index of the modules, not the parent entry of each of them.
const matches = (pathname: string, href: string) => pathname === href || (href !== '/m' && pathname.startsWith(`${href}/`));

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

  // An administrator without a second step can only set it up; every other call would be refused anyway.
  const mustSetUpMfa = session?.me.mfaSetupRequired;
  useEffect(() => {
    if (mustSetUpMfa && pathname !== '/m/akun') router.replace('/m/akun');
  }, [mustSetUpMfa, pathname, router]);

  if (!session) {
    return (
      <main className="p-6">
        <Status loading={!error} error={error} />
      </main>
    );
  }
  const { me, school, student, demo } = session;
  const role = me.membership?.role;
  const look = role ? looks[role] : platformLook;
  const brand = school ? branding[school.code] : undefined;
  const sections = menuFor(me);
  const links = [...sections.flatMap((section) => section.items), ...accountLinks(role), ...allPages(role)];
  // Module pages check the role themselves.
  const allowed = pathname.startsWith('/m/') || links.some(({ href }) => matches(pathname, href));
  const current = links.find(({ href }) => matches(pathname, href));
  const dashboard = pathname === '/dashboard';
  const title = dashboard ? (role ? pageTitle[role] : 'Dashboard') : (current?.label ?? 'Sistem Informasi Sekolah');
  const schoolName = school?.name ?? 'Platform';
  const subtitle = role === 'SCHOOL_ADMIN' ? `Sistem Informasi ${brand?.shortName ?? schoolName}` : schoolName;
  const art = role ? brand?.sidebarArt?.[role] : undefined;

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
            'fixed inset-y-0 left-0 z-40 shrink-0 flex-col overflow-hidden print:hidden! bg-gradient-to-b from-[#0b2a64] to-[#082052] text-white lg:sticky lg:top-0 lg:h-screen',
            look.width,
            drawer ? 'flex' : 'hidden',
            collapsed ? 'lg:hidden' : 'lg:flex',
          )}
        >
          <SidebarArt role={role} image={art} />
          <div className={cn('relative flex items-center px-6', look.head, look.stacked ? 'flex-col gap-2 text-center' : 'gap-3')}>
            <SchoolLogo code={school?.code} className={look.stacked ? 'size-20' : undefined} />
            <p className="text-[1.05rem] leading-tight font-bold">
              {brand?.nameLines
                ? brand.nameLines.map((line, index) => (
                    <span key={line} className={cn('block', index === brand.nameLines!.length - 1 && 'text-[0.9rem] font-medium', look.stacked && index < 2 && 'text-[1.3rem]')}>
                      {line}
                    </span>
                  ))
                : (school?.name ?? 'Sistem Informasi Sekolah')}
            </p>
          </div>
          <Sidebar sections={sections} pathname={pathname} look={look} onNavigate={() => setDrawer(false)} />
          {look.logout !== 'none' && (
            <div className={cn('relative px-3.5', look.logout === 'red' ? 'pb-[4.5rem]' : 'pb-52')}>
              <button
                type="button"
                onClick={logout}
                className={cn(
                  'flex items-center gap-4 text-sm font-medium',
                  look.logout === 'red' ? 'rounded-full bg-[#8e1f33] px-4 py-1.5 pr-7 hover:bg-[#a9243c]' : 'w-full rounded-lg px-4 py-2 hover:bg-white/10',
                )}
              >
                <LogOut aria-hidden className="size-5" /> Keluar
              </button>
            </div>
          )}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex min-h-[5.35rem] items-center gap-2 px-3 py-3 sm:gap-3 lg:gap-6 lg:px-6 print:hidden!">
            <button type="button" aria-label="Buka atau tutup menu" onClick={toggleMenu} className="rounded-lg p-1 hover:bg-accent">
              <Menu aria-hidden className="size-8" strokeWidth={2.75} />
            </button>
            <div className="mr-auto min-w-0">
              <p className="truncate text-lg leading-tight font-extrabold sm:text-[1.45rem]">{title}</p>
              <p className="truncate text-sm text-muted-foreground sm:text-base">{subtitle}</p>
            </div>
            {demo && dashboard && (
              <span className="rounded-full border border-amber-400 bg-amber-50 px-2 py-0.5 text-[0.65rem] font-semibold whitespace-nowrap text-amber-800 sm:px-2.5 sm:text-xs">
                <span className="max-sm:sr-only">Data </span>contoh
              </span>
            )}
            <p className="hidden items-center gap-3 border-r border-[#c3cfe6] py-1 pr-5 text-sm font-medium md:flex">
              <CalendarDays aria-hidden className="size-6" />
              {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
            <AccountMenu key={pathname} session={session} subtitle={student?.currentClass?.name ?? (role && demo?.userSubtitle[role])} />
          </header>
          <main className="grid content-start gap-4 px-3 pb-2 lg:pr-4 lg:pl-3.5">
            {allowed ? children : <Status error="Anda tidak memiliki akses ke halaman ini." />}
          </main>
        </div>
      </div>
    </SessionContext.Provider>
  );
}

function AccountMenu({ session, subtitle }: { session: Session; subtitle?: string }) {
  const { me, memberships, demo, student } = session;
  const role = me.membership?.role;
  const admin = role === 'SCHOOL_ADMIN';
  const photo = student?.photoFileId ? fileUrl(student.photoFileId) : role ? demo?.avatar[role] : undefined;
  return (
    <details className="relative">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg p-1 hover:bg-accent [&::-webkit-details-marker]:hidden">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- local sample artwork
          <img src={photo} alt="" className="size-12 rounded-full object-cover" />
        ) : (
          <span aria-hidden className="grid size-9 place-items-center rounded-full bg-[#0b1f47] text-white">
            <UserRound className="size-6" fill="currentColor" />
          </span>
        )}
        <span className="hidden leading-tight sm:block">
          <span className="block text-sm font-semibold">{me.fullName}</span>
          {!admin && <span className="block text-xs text-muted-foreground">{subtitle ?? (role ? roleLabel[role] : 'Super Admin')}</span>}
        </span>
        <ChevronDown aria-hidden className="size-4" strokeWidth={3} />
        <span className="sr-only">Menu akun</span>
      </summary>
      <div className="absolute right-0 z-50 mt-2 grid w-60 gap-1 rounded-xl border bg-card p-2 text-sm shadow-lg">
        <p className="px-2 py-1 text-xs text-muted-foreground">{me.email}</p>
        {accountLinks(role).map(({ label, icon: Icon, href }) => (
          <Link key={href} href={href} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-accent">
            <Icon aria-hidden className="size-4" /> {label}
          </Link>
        ))}
        {memberships.length > 1 && (
          <select
            aria-label="Ganti sekolah atau peran"
            className="h-8 rounded-lg border border-input bg-card px-2"
            value={me.membership?.id ?? ''}
            onChange={(event) => switchSchool(event.target.value)}
          >
            <option value="" disabled>Pilih sekolah</option>
            {memberships.map((item) => (
              <option key={item.id} value={item.id}>{item.schoolName} ({roleLabel[item.role]})</option>
            ))}
          </select>
        )}
        <button type="button" onClick={logout} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-destructive hover:bg-accent">
          <LogOut aria-hidden className="size-4" /> Keluar
        </button>
      </div>
    </details>
  );
}

function SidebarArt({ role, image }: { role?: Role; image?: string }) {
  if (role === 'SCHOOL_ADMIN') {
    return (
      <svg aria-hidden viewBox="0 0 265 70" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-[4.4rem] w-full">
        <path d="M0 62 C 90 66, 190 40, 265 0 L265 14 C 195 52, 95 76, 0 70 Z" fill="#f7c531" />
        <path d="M0 70 C 95 76, 195 52, 265 14 L265 70 Z" fill="#ffffff" fillOpacity="0.12" />
      </svg>
    );
  }
  if (!image) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- local decoration
    <img src={image} alt="" className="pointer-events-none absolute inset-x-0 bottom-0 w-full [mask-image:linear-gradient(to_bottom,transparent,black_30%)]" />
  );
}

function Sidebar({
  sections,
  pathname,
  look,
  onNavigate,
}: {
  sections: MenuSection[];
  pathname: string;
  look: (typeof looks)[Role];
  onNavigate: () => void;
}) {
  const stacked = look.stacked;
  // Groups the person opened or closed; otherwise a group is open only while it holds the current page.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  return (
    <nav
      aria-label="Menu utama"
      className={cn(
        'relative min-h-0 flex-1 overflow-y-auto px-3.5 [scrollbar-color:rgb(255_255_255/0.3)_transparent] [scrollbar-width:thin]',
        // Without a logout row the sidebar art sits under the menu; leave room so the last items scroll clear of it.
        look.logout === 'none' ? 'pb-[5rem]' : 'pb-2',
      )}
    >
      {sections.map((section, index) => {
        const key = section.title ?? String(index);
        const holdsCurrent = section.items.some(({ href }) => matches(pathname, href));
        const open = !section.collapsible || (toggled[key] ?? holdsCurrent);
        const listId = `menu-group-${index}`;
        return (
          <div key={key} className={cn(index > 0 && 'mt-3', stacked && index === 1 && 'mt-5 [&>p]:pb-3',index > 1 && 'border-t border-white/20', index > 1 && (section.small ? 'mt-1.5 pt-1.5' : 'pt-3'))}>
            {section.title && section.collapsible ? (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={listId}
                onClick={() => setToggled((current) => ({ ...current, [key]: !open }))}
                className="flex w-full items-center justify-between rounded-lg px-3 py-0.5 text-left text-xs font-medium hover:bg-white/10"
              >
                {section.title}
                <ChevronDown aria-hidden className={cn('size-4 transition-transform', open && 'rotate-180')} strokeWidth={2.4} />
              </button>
            ) : (
              section.title && <p className={cn('px-3 pb-1', section.small ? 'text-xs font-medium' : 'text-[0.82rem] font-semibold text-white/80')}>{section.title}</p>
            )}
            {open && (
              <ul id={listId}>
                {section.items.map(({ label, icon: Icon, href }) => {
                  const active = matches(pathname, href);
                  const dashboard = href === '/dashboard';
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        onClick={onNavigate}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex items-center gap-4 px-3.5 leading-tight font-medium',
                          section.small ? 'min-h-[1.45rem] gap-3 text-[0.68rem]' : look.row,
                          dashboard && cn('font-semibold', stacked ? 'min-h-[3.1rem]' : 'min-h-[2.75rem]'),
                          active ? look.active : 'rounded-lg hover:bg-white/10',
                        )}
                      >
                        <Icon aria-hidden className={cn('shrink-0', section.small ? 'size-4' : stacked ? 'size-6' : 'size-5')} strokeWidth={2.4} />
                        {label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}
