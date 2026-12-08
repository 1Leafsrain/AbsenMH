'use client';

import Link from 'next/link';
import { useSession } from '@/components/app-shell';
import { FamilyAttendance } from '@/components/attendance-family';
import { RollCall } from '@/components/attendance-roll';
import { PageTitle, Status } from '@/components/ui-kit';

const link = 'font-semibold text-primary hover:underline';

export default function Attendance() {
  const role = useSession().me.membership?.role;
  if (!role) return <Status error="Anda tidak memiliki akses ke halaman ini." />;
  const staff = role === 'SCHOOL_ADMIN' || role === 'TEACHER';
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
        <Link href="/agenda?kategori=libur" className={link}>Hari Libur</Link>
      </p>
      {staff ? <RollCall /> : <FamilyAttendance />}
    </>
  );
}
