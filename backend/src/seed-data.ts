// Synthetic data only. Used by the local seed and the integration tests.
import { createAccount } from './auth/accounts.js';
import { hashPassword } from './auth/password.js';
import { Db, setScope } from './database/db.js';
import type { Role } from './generated/prisma/client.js';

export async function seedPlatformAdmin(db: Db, email: string, password: string) {
  const passwordHash = await hashPassword(password);
  await db.global.user.upsert({
    where: { email },
    update: {},
    create: { email, passwordHash, fullName: 'Super Admin Contoh', isPlatformAdmin: true },
  });
}

export async function seedSchool(
  db: Db,
  input: {
    code: string;
    name: string;
    domain: string;
    password: string;
    students: string[];
    motto?: string;
    /** Two class names; the first one gets the homeroom teacher. */
    classNames?: [string, string];
  },
) {
  const existing = await db.global.school.findUnique({ where: { code: input.code } });
  if (existing) return null;
  const [firstClass, secondClass] = input.classNames ?? ['10-A', '10-B'];

  return db.run({}, async (tx) => {
    const school = await tx.school.create({
      data: { code: input.code, name: input.name, address: 'Alamat contoh', motto: input.motto },
    });
    const schoolId = school.id;
    await setScope(tx, { schoolId });
    const login = (role: Role, name: string, fullName: string) =>
      createAccount(tx, schoolId, role, { email: `${name}@${input.domain}`, password: input.password, fullName });

    await login('SCHOOL_ADMIN', 'admin', `Admin ${input.name}`);
    const teacherUser = await login('TEACHER', 'guru', 'Ibu Guru Contoh');
    const studentUser = await login('STUDENT', 'siswa', input.students[0]);
    const guardianUser = await login('GUARDIAN', 'ortu', 'Bapak Wali Contoh');

    const teacher = await tx.teacher.create({
      data: { schoolId, userId: teacherUser, employeeNumber: 'G-001', fullName: 'Ibu Guru Contoh' },
    });
    const year = await tx.academicYear.create({
      data: { schoolId, name: '2026/2027', startDate: new Date('2026-07-13'), endDate: new Date('2027-06-19'), isActive: true },
    });
    const homeroom = await tx.schoolClass.create({
      data: { schoolId, academicYearId: year.id, name: firstClass, gradeLevel: 10, homeroomTeacherId: teacher.id },
    });
    const other = await tx.schoolClass.create({ data: { schoolId, academicYearId: year.id, name: secondClass, gradeLevel: 10 } });
    const guardian = await tx.guardian.create({
      data: { schoolId, userId: guardianUser, fullName: 'Bapak Wali Contoh', phone: '0800 0000 0000' },
    });

    const students = [];
    for (const [index, fullName] of input.students.entries()) {
      const student = await tx.student.create({
        data: {
          schoolId,
          fullName,
          studentNumber: `S-${String(index + 1).padStart(3, '0')}`,
          userId: index === 0 ? studentUser : undefined,
        },
      });
      students.push(student);
      await tx.classStudent.create({
        data: { schoolId, studentId: student.id, classId: index < Math.ceil(input.students.length / 2) ? homeroom.id : other.id },
      });
    }
    await tx.studentGuardian.create({
      data: { schoolId, studentId: students[0].id, guardianId: guardian.id, relationship: 'FATHER', isPrimary: true },
    });
    return { schoolId, students, homeroom, other, teacher, year, guardian };
  });
}
