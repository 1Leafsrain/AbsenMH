import {
  Archive,
  Book,
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  FileCheck,
  FileText,
  GraduationCap,
  Handshake,
  House,
  IdCard,
  Info,
  Landmark,
  Library,
  type LucideIcon,
  Bell,
  MessageCircle,
  NotebookPen,
  Settings,
  Star,
  Store,
  UserPlus,
  UserRound,
  Users,
  UsersRound,
  Vote,
} from 'lucide-react';
import type { Me } from './types';

/** An item without `href` is a feature that does not exist yet. */
export interface MenuItem {
  label: string;
  icon: LucideIcon;
  href?: string;
}
export interface MenuSection {
  title?: string;
  items: MenuItem[];
}

const home: MenuSection = { items: [{ label: 'Dashboard', icon: House, href: '/dashboard' }] };
const soon = (label: string, icon: LucideIcon): MenuItem => ({ label, icon });

const admin: MenuSection[] = [
  home,
  {
    title: 'Menu Utama',
    items: [
      { label: 'Data Kelas', icon: GraduationCap, href: '/kelas' },
      { label: 'Data Siswa', icon: Users, href: '/siswa' },
      { label: 'Data Guru', icon: UsersRound, href: '/guru' },
      { label: 'Profil Sekolah', icon: Building2, href: '/sekolah' },
      soon('Info & Data PPDB', UserPlus),
      soon('Absensi Siswa', CalendarCheck),
      soon('Data Siswa Akademik & Non Akademik', BookOpen),
      soon('Jadwal Libur & Agenda', CalendarDays),
      soon('Kerja Sama Sekolah', Handshake),
      soon('Bank Soal', ClipboardList),
      soon('Nilai Ujian', FileCheck),
      soon('Jadwal Ujian', CalendarDays),
      soon('Pengaturan Kartu Ujian Siswa', IdCard),
    ],
  },
  { title: 'Database', items: [soon('Arsip Sekolah', Archive), soon('Pemilihan Ketua Digital & Guru Favorit', Vote)] },
  { title: 'Perpustakaan', items: [soon('e-Book Kelas 3', Book), soon('e-Book Kelas 2', Book), soon('e-Book Kelas 1', Book), soon('e-Kantin', Store)] },
];

const teacher: MenuSection[] = [
  home,
  {
    title: 'Menu Utama',
    items: [
      { label: 'Data Kelas', icon: GraduationCap, href: '/kelas' },
      { label: 'Data Siswa', icon: Users, href: '/siswa' },
      soon('Absensi', CalendarCheck),
      soon('Ujian Sekolah', FileText),
      soon('Pemilihan', Vote),
      soon('E-Perpustakaan', Library),
      soon('Informasi Sekolah', Info),
    ],
  },
  { items: [soon('Pengaturan', Settings)] },
];

const student: MenuSection[] = [
  home,
  {
    title: 'Menu Utama',
    items: [
      { label: 'Profil Siswa', icon: UserRound, href: '/profil' },
      soon('Absensi Siswa', CalendarCheck),
      soon('Jadwal & Agenda', CalendarDays),
      soon('Ujian Sekolah', FileText),
      soon('Nilai Akademik', GraduationCap),
      soon('Voting Digital', Vote),
      soon('E-Perpustakaan', Library),
      soon('E-Kantin', Store),
    ],
  },
  {
    title: 'Layanan Siswa',
    items: [
      soon('Materi & Tugas', NotebookPen),
      soon('Prestasi Siswa', Star),
      soon('Ekstrakurikuler', UsersRound),
      soon('Konseling & Pengaduan', MessageCircle),
      soon('Administrasi', ClipboardList),
      soon('Notifikasi', Bell),
      soon('Pengaturan Akun', Settings),
    ],
  },
];

// The design reference has no parent screens yet.
const guardian: MenuSection[] = [
  home,
  { title: 'Menu Utama', items: [soon('Absensi Anak', CalendarCheck), soon('Jadwal & Agenda', CalendarDays), soon('Informasi Sekolah', Info)] },
];

/** Navigation is convenience only; the API enforces every permission. */
export function menuFor(me: Me): MenuSection[] {
  const role = me.membership?.role;
  const sections = role === 'SCHOOL_ADMIN' ? admin : role === 'TEACHER' ? teacher : role === 'STUDENT' ? student : role === 'GUARDIAN' ? guardian : [home];
  if (!me.isPlatformAdmin) return sections;
  return [...sections, { title: 'Platform', items: [{ label: 'Daftar Sekolah', icon: Landmark, href: '/platform' }] }];
}
