'use client';

import { useSession } from '@/components/app-shell';
import { CredentialsPanel, type Device, DevicesPanel, EventsPanel, Simulator, StartTimePanel, type TapEvent } from '@/components/devices';
import { PageTitle, Panel, Status } from '@/components/ui-kit';
import { useApi } from '@/lib/api';

export default function Devices() {
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  const devices = useApi<Device[]>(admin ? '/devices' : null);
  const events = useApi<TapEvent[]>(admin ? '/devices/events?limit=30' : null);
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
      <CredentialsPanel onChange={events.reload} />
      <EventsPanel events={events} />
    </>
  );
}
