'use client';

import type { BulletinState } from '@/components/bulletin';
import { Status } from '@/components/ui-kit';
import { useApi } from '@/lib/api';
import { clock, type Lesson, weekdayOf } from '@/lib/school';

const circles = ['bg-[#d6e4fd] text-[#1257d6]', 'bg-[#d6e4fd] text-[#1257d6]', 'bg-[#e8dcfb] text-[#6d28d9]'];

/** Today in the school's time zone, taken from the overview. The API limits the list to the signed-in person. */
export function TodayLessons({ bulletin, teaching }: { bulletin: BulletinState; teaching?: boolean }) {
  const today = bulletin.data?.today;
  const { data, loading, error } = useApi<Lesson[]>(today ? `/lessons?weekday=${weekdayOf(today)}` : null);
  return (
    <>
      <Status loading={bulletin.loading || (!!today && loading)} error={bulletin.error || error} empty={data?.length === 0 ? 'Tidak ada jadwal hari ini.' : undefined} />
      <ol className={`grid flex-1 content-center ${teaching ? 'divide-y' : 'gap-1.5'}`}>
        {data?.slice(0, 4).map((lesson, index) => (
          <li key={lesson.id} className={teaching ? 'flex min-h-[3.3rem] items-center gap-5 px-1 text-[0.88rem]' : 'flex min-h-[2.4rem] items-center gap-4 rounded-lg bg-[#eef3fd] px-4 text-[0.85rem] font-medium'}>
            <span className={`grid shrink-0 place-items-center rounded-full font-bold ${teaching ? 'size-10 bg-[#dfe9fc] text-base text-[#1550b0]' : `size-7 ${circles[index % circles.length]}`}`}>{index + 1}</span>
            <span className={`mr-auto min-w-0 truncate ${teaching ? 'font-bold' : 'pl-2'}`}>
              {lesson.subject.name}
              {teaching && ` – ${lesson.schoolClass.name}`}
            </span>
            <span className="font-medium whitespace-nowrap">{clock(lesson.startTime, lesson.endTime)}</span>
          </li>
        ))}
      </ol>
    </>
  );
}
