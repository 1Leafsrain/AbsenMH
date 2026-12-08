'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { FamilyAttendance } from '@/components/attendance-family';
import { RollCall } from '@/components/attendance-roll';
import { PageTitle, Status } from '@/components/ui-kit';
import { api, useApi } from '@/lib/api';

const link = 'font-semibold text-primary hover:underline';

export default function Attendance() {
  const role = useSession().me.membership?.role;
  if (!role) return <Status error="Anda tidak memiliki akses ke halaman ini." />;
  const staff = role === 'SCHOOL_ADMIN' || role === 'TEACHER';
  const admin = role === 'SCHOOL_ADMIN';
  return (
    <>
      <PageTitle
        title={staff ? 'Absensi Siswa' : role === 'GUARDIAN' ? 'Absensi Anak' : 'Absensi Saya'}
        description={
          staff
            ? 'Absen harian terisi otomatis dari kartu di gerbang; di sini wali kelas memeriksa dan mengoreksinya (lupa kartu, sakit, izin). Absen per mata pelajaran diisi pengajarnya.'
            : 'Dicatat dari kartu di gerbang dan oleh guru di sekolah.'
        }
      />
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <Link href="/m/izin" className={link}>Sakit &amp; Izin</Link>
        {staff && <Link href="/m/rekap-absen" className={link}>Rekap Absen</Link>}
        {staff && <Link href="/m/cetak-absen" className={link}>Cetak Absen</Link>}
        {admin && <Link href="/m/wali-kelas" className={link}>Wali Kelas</Link>}
        <Link href="/agenda?kategori=libur" className={link}>Hari Libur</Link>
      </p>
      {admin && <CheckInSwitch />}
      {staff ? <RollCall /> : <FamilyAttendance />}
    </>
  );
}

/** The school's choice whether students may mark themselves present for a running lesson from their own phone. */
function CheckInSwitch() {
  const setting = useApi<{ studentCheckIn: boolean }>('/settings/check-in');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const on = setting.data?.studentCheckIn;

  async function change(studentCheckIn: boolean) {
    setSaving(true);
    setError('');
    try {
      await api('/settings/check-in', { method: 'PUT', body: { studentCheckIn } });
      setting.reload();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (setting.error) return <Status error={setting.error} />;
  if (on === undefined) return null;
  return (
    <div className="grid gap-1 rounded-lg border bg-card px-3 py-2 text-sm">
      <label className="flex items-center gap-2 font-semibold">
        <input type="checkbox" checked={on} disabled={saving} onChange={(event) => change(event.target.checked)} />
        Siswa boleh absen sendiri per mata pelajaran (menu Absen Kelas)
      </label>
      <p className="text-muted-foreground">
        {on
          ? 'Siswa menekan Absen dari akunnya selama pelajaran berlangsung, dan hanya setelah tercatat hadir di sekolah hari itu (tap kartu di gerbang, atau dicatat wali kelas bila lupa kartu) dan belum tap pulang. Guru pengajar tetap bisa mengoreksi.'
          : 'Mati: cocok bila siswa tidak boleh membawa HP. Absensi per mata pelajaran diisi guru pengajar (Hadir, Sakit, Izin, Alpa).'}
      </p>
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
  );
}
