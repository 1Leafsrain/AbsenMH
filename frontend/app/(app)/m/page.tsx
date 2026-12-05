'use client';

import Link from 'next/link';
import { useSession } from '@/components/app-shell';
import { PageTitle } from '@/components/ui-kit';
import { allPages } from '@/lib/menu';

export default function AllModules() {
  const role = useSession().me.membership?.role;
  return (
    <>
      <PageTitle title="Semua Menu" description="Seluruh halaman yang tersedia untuk peran Anda." />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {allPages(role).map(({ label, icon: Icon, href }) => (
          <li key={href}>
            <Link href={href} className="flex h-full min-h-24 flex-col items-center justify-center gap-2 rounded-xl border bg-card p-3 text-center text-sm font-semibold shadow-sm hover:ring-2 hover:ring-ring">
              <Icon aria-hidden className="size-7 text-[#1550b0]" />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
