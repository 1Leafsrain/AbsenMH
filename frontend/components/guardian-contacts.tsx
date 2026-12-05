'use client';

import { MessageCircle } from 'lucide-react';
import { useSession } from '@/components/app-shell';
import { Status } from '@/components/ui-kit';
import { useApi } from '@/lib/api';
import { whatsappLink } from '@/lib/school';
import type { Guardian } from '@/lib/types';

const relationship = { FATHER: 'Ayah', MOTHER: 'Ibu', OTHER: 'Wali lain' };

/**
 * A student's guardians, each with a WhatsApp click-to-chat link. The default
 * message names only the school, so no student data goes into the address.
 */
export function GuardianContacts({ guardians, message }: { guardians: ReturnType<typeof useApi<Guardian[]>>; message?: string }) {
  const { school } = useSession();
  const text = message || `Yth. Bapak/Ibu wali siswa, kami dari ${school?.name ?? 'sekolah'}.`;
  return (
    <>
      <Status loading={guardians.loading} error={guardians.error} empty={guardians.data?.length === 0 ? 'Belum ada wali.' : undefined} />
      <ul className="grid gap-2 text-sm">
        {guardians.data?.map((item) => {
          const link = item.phone ? whatsappLink(item.phone, text) : null;
          return (
            <li key={item.guardianId} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="mr-auto">
                {item.fullName} · {relationship[item.relationship]}
                {item.phone ? ` · ${item.phone}` : ''}
                {item.isPrimary ? ' · Utama' : ''}
              </span>
              {link && (
                <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 font-semibold text-green-800 hover:bg-accent">
                  <MessageCircle aria-hidden className="size-4" /> Buka WhatsApp
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
