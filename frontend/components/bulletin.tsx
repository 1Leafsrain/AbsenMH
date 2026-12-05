'use client';

import { CalendarDays, Megaphone } from 'lucide-react';
import { AgendaList } from '@/components/dashboard-ui';
import { Status } from '@/components/ui-kit';
import { useApi } from '@/lib/api';
import type { AgendaEvent, Bulletin } from '@/lib/types';

export const useBulletin = () => useApi<Bulletin>('/bulletin');
export type BulletinState = ReturnType<typeof useBulletin>;

/** A number from the overview: a placeholder while loading, a dash if it could not be read. */
export const count = (state: BulletinState, pick: (data: Bulletin) => number) =>
  state.data ? pick(state.data) : state.error ? '-' : '…';

/** Calendar dates come as YYYY-MM-DD and must not shift with the viewer's time zone. */
export const formatDate = (iso: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('id-ID', { ...options, timeZone: 'UTC' });

export const postedOn = (timestamp: string) =>
  new Date(timestamp).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

export const dateRange = ({ startDate, endDate }: AgendaEvent) =>
  startDate === endDate ? formatDate(startDate) : `${formatDate(startDate, { day: 'numeric', month: 'long' })} – ${formatDate(endDate)}`;

export const timeRange = ({ startTime, endTime }: AgendaEvent) =>
  startTime ? [startTime, endTime].filter(Boolean).join(' – ').replaceAll(':', '.') : null;

function agendaItem(event: AgendaEvent) {
  const until = event.endDate === event.startDate ? null : `s.d. ${formatDate(event.endDate, { day: 'numeric', month: 'short' })}`;
  return {
    id: event.id,
    day: event.startDate.slice(8),
    month: formatDate(event.startDate, { month: 'short' }),
    title: event.title,
    detail: [until, timeRange(event), event.location].filter(Boolean).join(' | ') || 'Sepanjang hari',
  };
}

export function UpcomingAgenda({ state }: { state: BulletinState }) {
  const { data, loading, error } = state;
  return (
    <>
      <Status loading={loading} error={error} empty={data?.agenda.length === 0 ? 'Belum ada agenda mendatang.' : undefined} />
      {!!data?.agenda.length && <AgendaList items={data.agenda.map(agendaItem)} />}
    </>
  );
}

/** Announcements cannot carry a picture yet: `image` is decoration, with an icon tile otherwise. */
export function Thumbnail({ image, className }: { image?: string; className: string }) {
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element -- local sample artwork
    return <img src={image} alt="" className={`shrink-0 rounded-lg object-cover ${className}`} />;
  }
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-lg bg-[#e6eefd] text-[#1257d6] ${className}`}>
      <Megaphone className="size-1/2 max-h-10" />
    </span>
  );
}

export function PostedOn({ at, className = '' }: { at: string; className?: string }) {
  return (
    <p className={`flex items-center gap-1.5 text-muted-foreground ${className}`}>
      <CalendarDays aria-hidden className="size-4" /> {postedOn(at)}
    </p>
  );
}
