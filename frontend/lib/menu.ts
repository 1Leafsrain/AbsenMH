import {
  Archive,
  ArrowUpFromLine,
  Bell,
  Book,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  ContactRound,
  DoorOpen,
  FileQuestion,
  FileText,
  GraduationCap,
  Handshake,
  House,
  IdCard,
  Info,
  KeyRound,
  Landmark,
  LayoutGrid,
  Library,
  type LucideIcon,
  Megaphone,
  MessageCircle,
  NotebookPen,
  Nfc,
  Printer,
  Settings,
  ShieldCheck,
  ShieldAlert,
  ShieldHalf,
  Shapes,
  Star,
  Store,
  UserPlus,
  UserRound,
  UserCheck,
  UserCog,
  Users,
  UsersRound,
  Vote,
  Wallet,
} from 'lucide-react';
import { TEACHER_ATTENDANCE } from './features';
import type { Me, Role } from './types';

export interface MenuItem {
  label: string;
  icon: LucideIcon;
  href: string;
}
export interface MenuSection {
  title?: string;
  /** Compact rows, used for the lower admin sections. */
  small?: boolean;
  /** Folds away under its title; opens by itself when it holds the current page. */
  collapsible?: boolean;
  items: MenuItem[];
}

const item = (label: string, icon: LucideIcon, href: string): MenuItem => ({ label, icon, href });

const home: MenuSection = { items: [item('Dashboard', House, '/dashboard')] };
const everything = item('Semua Menu', LayoutGrid, '/m');

const sidebars: Record<Role, MenuSection[]> = {
  SCHOOL_ADMIN: [
    home,
    {
      title: 'Menu Utama',
      items: [
        item('Data Kelas', GraduationCap, '/kelas'),
        item('Data Siswa', Users, '/siswa'),
        item('Data Siswa Akademik & Non Akademik', BookOpen, '/m/data-siswa'),
        item('Jadwal Libur & Agenda', CalendarDays, '/agenda'),
        item('Kerja Sama Sekolah', Handshake, '/m/kerja-sama'),
        item('Bank Soal', FileQuestion, '/m/bank-soal'),
        item('Nilai Ujian', ShieldCheck, '/m/nilai'),
        item('Jadwal Ujian', ShieldHalf, '/m/ujian'),
        item('Pengaturan Untuk Kartu Ujian Siswa', Megaphone, '/m/kartu-ujian'),
        everything,
      ],
    },
    { title: 'Database', small: true, items: [item('Arsip Sekolah', Archive, '/m/arsip'), item('Pemilihan Ketua Digital dan Guru Favorit', Vote, '/m/pemilihan')] },
    {
      title: 'Perpustakaan',
      small: true,
      items: [item('e Book Kelas 3', Book, '/m/ebook-12'), item('e Book Kelas 2', Book, '/m/ebook-11'), item('e Book Kelas 1', Book, '/m/ebook-10'), item('e Kantin', Store, '/m/e-kantin')],
    },
  ],
  TEACHER: [
    home,
    {
      title: 'MENU UTAMA',
      items: [
        item('Absensi', Users, '/m/absensi'),
        item('Ujian Sekolah', FileText, '/m/ujian'),
        item('Pemilihan', Vote, '/m/pemilihan'),
        item('E-Perpustakaan', BookOpen, '/m/e-perpus'),
        item('Informasi Sekolah', Info, '/pengumuman'),
        everything,
      ],
    },
    { items: [item('Pengaturan', Settings, '/m/akun')] },
  ],
  STUDENT: [
    home,
    {
      title: 'MENU UTAMA',
      items: [
        item('Profil Siswa', UserRound, '/profil'),
        item('Absensi Siswa', ContactRound, '/m/absensi'),
        item('Absen Kelas', UserCheck, '/m/absen-kelas'),
        item('Jadwal & Agenda', CalendarDays, '/agenda'),
        item('Ujian Sekolah', GraduationCap, '/m/ujian'),
        item('Nilai Akademik', GraduationCap, '/m/nilai'),
        item('Voting Digital', Vote, '/m/pemilihan'),
        item('E-Perpustakaan', BookOpen, '/m/e-perpus'),
        item('E-Kantin', Store, '/m/e-kantin'),
      ],
    },
    {
      title: 'LAYANAN SISWA',
      items: [
        item('Materi & Tugas', NotebookPen, '/m/materi'),
        item('Prestasi Siswa', Star, '/m/prestasi'),
        item('Ekstrakurikuler', UsersRound, '/m/ekskul'),
        item('Konseling & Pengaduan', MessageCircle, '/m/konseling'),
        item('Administrasi', ClipboardList, '/m/keuangan'),
        item('Notifikasi', Bell, '/m/notifikasi'),
        item('Pengaturan Akun', Settings, '/m/akun'),
        everything,
      ],
    },
  ],
  // The design reference has no parent screens.
  GUARDIAN: [
    home,
    {
      title: 'MENU UTAMA',
      items: [
        item('Absensi Anak', CalendarCheck, '/m/absensi'),
        item('Jadwal Pelajaran', CalendarClock, '/m/jadwal'),
        item('Nilai Anak', ShieldCheck, '/m/nilai'),
        item('Tagihan', Wallet, '/m/keuangan'),
        item('Jadwal & Agenda', CalendarDays, '/agenda'),
        item('Informasi Sekolah', Library, '/pengumuman'),
        everything,
      ],
    },
  ],
};

const all: Role[] = ['SCHOOL_ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN'];
const staff: Role[] = ['SCHOOL_ADMIN', 'TEACHER'];
const admin: Role[] = ['SCHOOL_ADMIN'];
const page = (roles: Role[], label: string, icon: LucideIcon, href: string) => ({ roles, ...item(label, icon, href) });

/** Every working page by topic: the "Semua Menu" screen, and the sidebar groups for pages the design does not list. */
const groups: { title: string; pages: ReturnType<typeof page>[] }[] = [
  {
    title: 'Absensi & Gerbang',
    pages: [
      page(all, 'Absensi Siswa', CalendarCheck, '/m/absensi'),
      page(['STUDENT'], 'Absen Kelas', UserCheck, '/m/absen-kelas'),
      page(all, 'Sakit & Izin', NotebookPen, '/m/izin'),
      ...(TEACHER_ATTENDANCE ? [page(['SCHOOL_ADMIN', 'TEACHER'], 'Absensi Guru', CalendarCheck, '/m/absensi-guru')] : []),
      page(admin, 'Monitor Gerbang', DoorOpen, '/m/monitor-gerbang'),
      page(admin, 'Kartu & Perangkat Absensi', Nfc, '/m/perangkat'),
      page(admin, 'Kartu Absensi', IdCard, '/m/kartu-absensi'),
      page(staff, 'Rekap Absen', ClipboardList, '/m/rekap-absen'),
      page(staff, 'Cetak Absen', Printer, '/m/cetak-absen'),
      page(staff, 'WhatsApp Wali', MessageCircle, '/m/whatsapp-wali'),
    ],
  },
  {
    title: 'Akademik',
    pages: [
      page(all, 'Mata Pelajaran', Shapes, '/m/mata-pelajaran'),
      page(all, 'Jurusan', Shapes, '/m/jurusan'),
      page(all, 'Jadwal Pelajaran & Mengajar', CalendarClock, '/m/jadwal'),
      page(all, 'Materi & Tugas', NotebookPen, '/m/materi'),
      page(staff, 'Modul Mengajar', BookOpen, '/m/modul-mengajar'),
      page(staff, 'Bank Soal', FileQuestion, '/m/bank-soal'),
      page(['SCHOOL_ADMIN', 'TEACHER', 'STUDENT'], 'Ujian', FileText, '/m/ujian'),
      page(all, 'Nilai & Leger', ShieldCheck, '/m/nilai'),
      page(all, 'Rapor', FileText, '/m/rapor'),
      page(['SCHOOL_ADMIN', 'STUDENT', 'GUARDIAN'], 'Kartu Ujian', IdCard, '/m/kartu-ujian'),
    ],
  },
  {
    title: 'Data Sekolah',
    pages: [
      page(staff, 'Data Kelas', GraduationCap, '/kelas'),
      page(staff, 'Data Siswa', Users, '/siswa'),
      page(admin, 'Data Guru', UsersRound, '/guru'),
      page(admin, 'Wali Kelas', UserCog, '/m/wali-kelas'),
      page(['STUDENT'], 'Profil Siswa', UserRound, '/profil'),
      page(all, 'Data Akademik & Non Akademik', ContactRound, '/m/data-siswa'),
      page(admin, 'Kenaikan Kelas', ArrowUpFromLine, '/m/kenaikan-kelas'),
      page(admin, 'PPDB', UserPlus, '/m/ppdb'),
      page(admin, 'Arsip Sekolah', Archive, '/m/arsip'),
      page(admin, 'Profil Sekolah', Landmark, '/sekolah'),
    ],
  },
  {
    title: 'Kesiswaan',
    pages: [
      page(all, 'Pelanggaran Siswa', ShieldAlert, '/m/pelanggaran'),
      page(all, 'Tata Tertib', Info, '/m/tata-tertib'),
      page(['SCHOOL_ADMIN', 'STUDENT'], 'Konseling & Pengaduan', MessageCircle, '/m/konseling'),
      page(all, 'Ekstrakurikuler', UsersRound, '/m/ekskul'),
      page(all, 'Prestasi', Star, '/m/prestasi'),
      page(['SCHOOL_ADMIN', 'TEACHER', 'STUDENT'], 'Pemilihan Digital', Vote, '/m/pemilihan'),
    ],
  },
  {
    title: 'Layanan',
    pages: [
      page(all, 'E-Perpustakaan', Library, '/m/e-perpus'),
      page(['SCHOOL_ADMIN', 'STUDENT', 'GUARDIAN'], 'Peminjaman Buku', Book, '/m/pinjam-buku'),
      page(all, 'E-Kantin', Store, '/m/e-kantin'),
      page(['SCHOOL_ADMIN', 'TEACHER', 'STUDENT'], 'Pesanan Kantin', ClipboardList, '/m/pesanan-kantin'),
      page(['SCHOOL_ADMIN', 'STUDENT', 'GUARDIAN'], 'Keuangan', Wallet, '/m/keuangan'),
      page(staff, 'Kerja Sama Sekolah', Handshake, '/m/kerja-sama'),
    ],
  },
  {
    title: 'Informasi & Akun',
    pages: [
      page(all, 'Pengumuman', Megaphone, '/pengumuman'),
      page(all, 'Agenda Sekolah', CalendarDays, '/agenda'),
      page(all, 'Notifikasi', Bell, '/m/notifikasi'),
      page(admin, 'Keamanan Akun', KeyRound, '/m/keamanan-akun'),
      page(all, 'Pengaturan Akun', Settings, '/m/akun'),
    ],
  },
];
const pages = groups.flatMap((group) => group.pages);

export const allPages = (role?: Role): MenuItem[] =>
  role ? pages.filter((entry) => entry.roles.includes(role)) : [item('Pengaturan Akun', Settings, '/m/akun')];

/** Navigation is convenience only; the API enforces every permission. */
export function menuFor(me: Me): MenuSection[] {
  const role = me.membership?.role;
  const designed = role ? sidebars[role] : [home];
  const sections = [...designed, ...moreFor(role, designed)];
  if (!me.isPlatformAdmin) return sections;
  return [...sections, { title: 'Platform', items: [item('Daftar Sekolah', Landmark, '/platform')] }];
}

/** Pages the design leaves out of the sidebar, by topic, so every feature is one click away. */
function moreFor(role: Role | undefined, designed: MenuSection[]): MenuSection[] {
  if (!role) return [];
  const shown = new Set(designed.flatMap((section) => section.items.map(({ href }) => href)));
  return groups
    .map((group) => ({
      title: group.title,
      small: true,
      collapsible: true,
      items: group.pages.filter((entry) => entry.roles.includes(role) && !shown.has(entry.href)).map(({ label, icon, href }) => item(label, icon, href)),
    }))
    .filter((section) => section.items.length > 0);
}

/** Working pages that the design does not list in the sidebar; they live in the account menu. */
export function accountLinks(role?: Role): MenuItem[] {
  const account = item('Pengaturan Akun', Settings, '/m/akun');
  if (!role) return [account];
  const announcements = item('Pengumuman', Megaphone, '/pengumuman');
  const own: Record<Role, MenuItem[]> = {
    SCHOOL_ADMIN: [announcements, item('Data Guru', UsersRound, '/guru'), item('Profil Sekolah', Landmark, '/sekolah')],
    TEACHER: [item('Agenda Sekolah', CalendarDays, '/agenda'), item('Data Kelas', GraduationCap, '/kelas'), item('Data Siswa', Users, '/siswa')],
    STUDENT: [announcements],
    GUARDIAN: [],
  };
  return [everything, ...own[role], account];
}
