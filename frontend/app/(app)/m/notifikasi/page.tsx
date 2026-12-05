'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { formatDate } from '@/components/bulletin';
import { PageTitle, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import type { Notice } from '@/lib/school';
import { cn } from '@/lib/utils';

export default function Notifications() {
  const { data, loading, error, reload } = useApi<Notice[]>('/notifications');
  const [failed, setFailed] = useState('');
  const unread = data?.filter((item) => !item.read) ?? [];

  async function mark(keys: string[]) {
    setFailed('');
    try {
      await api('/notifications/read', { method: 'POST', body: { keys } });
      reload();
    } catch (failure) {
      setFailed((failure as Error).message);
    }
  }

  return (
    <>
      <PageTitle
        title="Notifikasi"
        description="Disusun dari pengumuman, agenda, tugas, ujian, tagihan, dan layanan lain. Hanya tampil di aplikasi; belum dikirim ke ponsel atau email."
      />
      {unread.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-semibold">{unread.length} belum dibaca</p>
          <Button type="button" size="sm" variant="outline" onClick={() => mark(unread.slice(0, 100).map((item) => item.id))}>
            Tandai semua sudah dibaca
          </Button>
        </div>
      )}
      {failed && <p role="alert" className="text-sm text-destructive">{failed}</p>}
      <Status loading={loading} error={error} empty={data?.length === 0 ? 'Tidak ada notifikasi.' : undefined} />
      <ul className="grid gap-2">
        {data?.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              onClick={() => { if (!item.read) void mark([item.id]); }}
              className={cn('flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm hover:bg-accent', !item.read && 'border-l-4 border-l-[#1257d6]')}
            >
              <Bell aria-hidden className={cn('size-5 shrink-0', item.read ? 'text-muted-foreground' : 'text-[#1257d6]')} />
              <span className="min-w-0">
                <span className={cn('block text-sm break-words', !item.read && 'font-semibold')}>
                  {!item.read && <span className="sr-only">Belum dibaca: </span>}
                  {item.title}
                </span>
                <span className="block text-xs text-muted-foreground">{item.detail} | {formatDate(item.date)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
