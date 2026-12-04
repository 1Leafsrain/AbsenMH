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
}
export interface Student {
  id: string;
  studentNumber: string;
  fullName: string;
  status: 'ACTIVE' | 'GRADUATED' | 'TRANSFERRED' | 'INACTIVE';
  birthDate: string | null;
  currentClass: { id: string; name: string } | null;
}
export interface SchoolClass {
  id: string;
  name: string;
  gradeLevel: number;
  academicYear: { id: string; name: string; isActive: boolean };
  homeroomTeacher: { id: string; fullName: string } | null;
  studentCount: number;
}
export interface Teacher {
  id: string;
  employeeNumber: string;
  fullName: string;
}
export interface AcademicYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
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
