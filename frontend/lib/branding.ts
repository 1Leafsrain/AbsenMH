import type { Role } from './types';

/**
 * Optional artwork per school, keyed by school code. Put the files under
 * `public/schools/<code>/` and list them here. Schools without artwork get a
 * built-in placeholder.
 */
export interface Branding {
  logo?: string;
  /** Name split into lines for the sidebar. */
  nameLines?: string[];
  /** Name used in the admin banner and subtitle. */
  shortName?: string;
  banner?: Partial<Record<Role, string>>;
  sidebarArt?: Partial<Record<Role, string>>;
}

const skas = '/schools/skas';

export const branding: Record<string, Branding> = {
  SKAS: {
    logo: `${skas}/logo.png`,
    nameLines: ['SMK', 'As-Salafiyah', 'Cirebon'],
    shortName: 'SMK As-Salafiyah',
    banner: {
      SCHOOL_ADMIN: `${skas}/banner-admin.jpg`,
      TEACHER: `${skas}/banner-teacher.jpg`,
      STUDENT: `${skas}/banner-student.jpg`,
      GUARDIAN: `${skas}/banner-student.jpg`,
    },
    sidebarArt: { TEACHER: `${skas}/sidebar-teacher.jpg`, STUDENT: `${skas}/sidebar-student.jpg` },
  },
};
