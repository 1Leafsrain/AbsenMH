'use client';

import { useSession } from '@/components/app-shell';
import { type CredentialSummary, SummaryLine } from '@/components/credentials';
import { type Device, DevicesPanel, EventsPanel, Simulator, StartTimePanel, type TapEvent } from '@/components/devices';
import { PageTitle, Panel, Status } from '@/components/ui-kit';
import { useApi } from '@/lib/api';

export default function Devices() {
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  const devices = useApi<Device[]>(admin ? '/devices' : null);
  const events = useApi<TapEvent[]>(admin ? '/devices/events?limit=30' : null);
  const cards = useApi<CredentialSummary>(admin ? '/credentials/summary' : null);
  if (!admin) return <Status error="Halaman ini hanya untuk admin sekolah." />;

  return (
    <>
      <PageTitle title="Kartu & Perangkat Absensi" description="Absensi lewat kartu RFID dan Face ID. Perangkat belum dipilih, jadi sementara berjalan sebagai simulasi." />
      <Panel title="Yang sudah dan belum">
        <ul className="grid list-disc gap-1 pl-5 text-sm">
          <li>Sudah: pendaftaran perangkat dan kartu, jalur ketukan lengkap (token perangkat, ketukan ganda, pengiriman ulang dari perangkat offline), pencatatan absensi siswa dan guru, serta log ketukan.</li>
          <li>
            Sudah: layar gerbang di <a href="/gerbang" target="_blank" rel="noopener" className="font-semibold text-primary underline underline-offset-2">/gerbang</a> untuk
            absen masuk dan pulang, <a href="/m/monitor-gerbang" className="font-semibold text-primary underline underline-offset-2">Monitor Gerbang</a>, dan antrean pesan WhatsApp wali.
          </li>
          <li>Simulasi: pengiriman WhatsApp ke wali (pesan ditandai terkirim tanpa benar-benar dikirim) dan perangkat Face ID. Untuk Face ID, yang tercatat hanya referensi dari terminal, tanpa foto atau data wajah, dan baru bekerja setelah persetujuan wali dicatat.</li>
          <li>Belum: perangkat keras asli, penyedia WhatsApp resmi, pemilihan terminal Face ID, dan keputusan retensi data biometrik anak.</li>
        </ul>
      </Panel>
      <StartTimePanel />
      <DevicesPanel devices={devices} />
      {devices.data && <Simulator devices={devices.data} onTap={() => { events.reload(); devices.reload(); }} />}
      <Panel title="Kartu dan referensi wajah">
        <div className="grid gap-3 text-sm">
          <Status loading={cards.loading} error={cards.error} />
          {cards.data && <SummaryLine summary={cards.data} />}
          <p>
            Pendaftaran, pencarian, blokir, dan persetujuan ada di halaman{' '}
            <a href="/m/kartu-absensi" className="font-semibold text-primary underline underline-offset-2">Kartu & Referensi Wajah</a>.
          </p>
        </div>
      </Panel>
      <EventsPanel events={events} />
    </>
  );
}
