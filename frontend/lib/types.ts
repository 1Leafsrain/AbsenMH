import type { FileInfo } from './api';

export type Role = 'SCHOOL_ADMIN' | 'TEACHER' | 'STUDENT' | 'GUARDIAN';

export const roleLabel: Record<Role, string> = {
  SCHOOL_ADMIN: 'Admin Sekolah',
  TEACHER: 'Guru',
  STUDENT: 'Siswa',
  GUARDIAN: 'Orang Tua / Wali',
};

export const statusLabel = {
  ACTIVE: 'Aktif',
  GRADUATED: 'Lulus',
  TRANSFERRED: 'Pindah',
  INACTIVE: 'Nonaktif',
  SUSPENDED: 'Ditangguhkan',
} as const;

export interface Membership {
  id: string;
  schoolId: string;
  schoolName: string;
  role: Role;
}
export interface Me {
  userId: string;
  email: string;
  fullName: string;
  isPlatformAdmin: boolean;
  membership: Membership | null;
  /** An administrator who has not set up the second step may only reach Pengaturan Akun. */
  mfaSetupRequired: boolean;
}
export interface Student {
  id: string;
  studentNumber: string;
  fullName: string;
  status: 'ACTIVE' | 'GRADUATED' | 'TRANSFERRED' | 'INACTIVE';
  birthDate: string | null;
  photoFileId: string | null;
  currentClass: { id: string; name: string; major: { name: string } | null } | null;
}
export interface SchoolClass {
  id: string;
  name: string;
  gradeLevel: number;
  academicYear: { id: string; name: string; isActive: boolean };
  homeroomTeacher: { id: string; fullName: string } | null;
  major: { id: string; code: string; name: string } | null;
  studentCount: number;
}
export interface Major {
  id: string;
  code: string;
  name: string;
}
export interface Teacher {
  id: string;
  employeeNumber: string;
  fullName: string;
  /** Sign-in e-mail, when the teacher has an account. */
  email?: string | null;
  /** Classes of the active year this teacher is homeroom teacher of. */
  homeroomOf?: string[];
}
export interface AcademicYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  /** First day of semester 2; empty until the school sets it. */
  secondSemesterStart: string | null;
  isActive: boolean;
}
export interface School {
  id: string;
  code: string;
  name: string;
  address: string | null;
  motto: string | null;
  status: 'ACTIVE' | 'SUSPENDED';
}
export interface Guardian {
  guardianId: string;
  fullName: string;
  phone: string | null;
  relationship: 'FATHER' | 'MOTHER' | 'OTHER';
  isPrimary: boolean;
}

export type Audience = 'ALL' | Exclude<Role, 'SCHOOL_ADMIN'>;
export const audienceLabel: Record<Audience, string> = {
  ALL: 'Semua',
  TEACHER: 'Guru',
  STUDENT: 'Siswa',
  GUARDIAN: 'Orang tua / wali',
};

export type EventCategory = 'ACTIVITY' | 'MEETING' | 'EXAM' | 'HOLIDAY';
export const categoryLabel: Record<EventCategory, string> = {
  ACTIVITY: 'Kegiatan',
  MEETING: 'Rapat',
  EXAM: 'Ujian',
  HOLIDAY: 'Libur',
};

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: Audience;
  important: boolean;
  createdAt: string;
  imageFileId: string | null;
  attachmentFileId: string | null;
  image: FileInfo | null;
  attachment: FileInfo | null;
}
export interface AgendaEvent {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  category: EventCategory;
  audience: Audience;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  seriesId: string | null;
  remindDays: number | null;
  imageFileId: string | null;
  attachmentFileId: string | null;
  image: FileInfo | null;
  attachment: FileInfo | null;
}
/** Dashboard overview: only what the signed-in role may see. */
export interface Bulletin {
  today: string;
  agendaToday: number;
  recentAnnouncements: number;
  announcements: Announcement[];
  important: Announcement | null;
  agenda: AgendaEvent[];
}
