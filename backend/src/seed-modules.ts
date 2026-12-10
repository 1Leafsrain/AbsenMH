// Synthetic records for the school modules of the reference school, dated around today.
// Used by the local seed and by local end-to-end checks. Skipped once the school has subjects.
import { schoolNow } from './common/school-time.js';
import type { Db } from './database/db.js';

export async function seedReferenceModules(db: Db, domain: string) {
  const school = await db.global.school.findUniqueOrThrow({ where: { code: 'SKAS' } });
  const schoolId = school.id;
  const teacherUser = await db.global.user.findUniqueOrThrow({ where: { email: `guru@${domain}` } });
  const studentUser = await db.global.user.findUniqueOrThrow({ where: { email: `siswa@${domain}` } });

  await db.run({ schoolId }, async (tx) => {
    if (await tx.subject.count({ where: { schoolId } })) return;
    const { today } = await schoolNow(tx, schoolId);
    const date = (offset: number) => new Date(today.getTime() + offset * 86_400_000);

    const teacher = await tx.teacher.findFirstOrThrow({ where: { schoolId, userId: teacherUser.id } });
    const student = await tx.student.findFirstOrThrow({ where: { schoolId, userId: studentUser.id } });
    const { schoolClass } = await tx.classStudent.findFirstOrThrow({
      where: { schoolId, studentId: student.id, endDate: null }, include: { schoolClass: true },
    });
    const otherClass = await tx.schoolClass.findFirst({ where: { schoolId, id: { not: schoolClass.id } } });
    const classmates = await tx.classStudent.findMany({ where: { schoolId, classId: schoolClass.id, endDate: null } });
    const second = await tx.teacher.create({ data: { schoolId, employeeNumber: 'G-900', fullName: 'Guru Contoh Kejuruan' } });

    const subject = async (code: string, name: string) => (await tx.subject.create({ data: { schoolId, code, name } })).id;
    const math = await subject('MTK', 'Matematika');
    const programming = await subject('PD', 'Pemrograman Dasar');
    const databases = await subject('BD', 'Basis Data');
    await subject('BIN', 'Bahasa Indonesia');

    const slots = [
      { classId: schoolClass.id, subjectId: math, teacherId: teacher.id, startTime: '07:00', endTime: '08:40' },
      { classId: schoolClass.id, subjectId: programming, teacherId: second.id, startTime: '09:00', endTime: '10:40' },
      { classId: schoolClass.id, subjectId: databases, teacherId: second.id, startTime: '11:00', endTime: '12:40' },
      ...(otherClass ? [{ classId: otherClass.id, subjectId: math, teacherId: teacher.id, startTime: '09:00', endTime: '10:40' }] : []),
    ];
    await tx.lesson.createMany({
      data: [1, 2, 3, 4, 5, 6].flatMap((weekday) => slots.map((slot) => ({ ...slot, schoolId, weekday }))),
    });

    const author = teacher.userId!;
    await tx.material.createMany({
      data: [
        { schoolId, kind: 'MATERIAL', title: 'Persamaan Linear', description: 'Baca ringkasan sebelum pertemuan berikutnya.', subjectId: math, classId: schoolClass.id, authorUserId: author },
        { schoolId, kind: 'ASSIGNMENT', title: 'Latihan Persamaan Linear', description: 'Kerjakan nomor 1 sampai 10.', dueDate: date(5), subjectId: math, classId: schoolClass.id, authorUserId: author },
        { schoolId, kind: 'MODULE', title: 'Modul Ajar Matematika Kelas X', description: 'Contoh modul untuk dibagikan antarguru.', subjectId: math, authorUserId: author },
      ],
    });

    const prompts: [string, string, string, string, string, string][] = [
      ['Hasil dari 12 + 8 × 2 adalah', '28', '40', '22', '32', 'A'],
      ['Jika 3x = 21, maka x adalah', '6', '7', '8', '9', 'B'],
      ['Nilai dari 5 pangkat 2 adalah', '10', '15', '25', '52', 'C'],
      ['Setengah dari 3/4 adalah', '3/2', '3/6', '6/4', '3/8', 'D'],
      ['Keliling persegi dengan sisi 6 cm adalah', '24 cm', '36 cm', '12 cm', '18 cm', 'A'],
    ];
    const paper = await tx.questionSet.create({
      data: { schoolId, subjectId: math, gradeLevel: schoolClass.gradeLevel, kind: 'DAILY', title: 'Latihan Bilangan dan Bangun Datar', description: 'Contoh paket soal pilihan ganda.', authorUserId: author },
    });
    const questions = [];
    for (const [index, [prompt, optionA, optionB, optionC, optionD, answer]] of prompts.entries()) {
      questions.push(
        await tx.question.create({
          data: { schoolId, subjectId: math, gradeLevel: schoolClass.gradeLevel, setId: paper.id, position: index + 1, prompt, optionA, optionB, optionC, optionD, answer, authorUserId: author },
        }),
      );
    }
    const exams = [
      { title: 'Ulangan Harian Matematika', kind: 'DAILY' as const, offset: 0, startTime: '00:00', endTime: '23:59', token: 'CONTOH' },
      { title: 'Ujian Semester Ganjil Matematika', kind: 'FINAL' as const, offset: 9, startTime: '07:00', endTime: '09:00', token: 'SEMUA1' },
    ];
    for (const { offset, ...exam } of exams) {
      // Semester 1, like the sample grades below.
      const created = await tx.exam.create({ data: { ...exam, semester: 1, schoolId, subjectId: math, classId: schoolClass.id, date: date(offset), authorUserId: author } });
      await tx.examQuestion.createMany({ data: questions.map((question, position) => ({ schoolId, examId: created.id, questionId: question.id, position })) });
    }

    await tx.grade.createMany({
      data: classmates.flatMap((member, index) =>
        [math, programming].flatMap((subjectId, offset) =>
          (['ASSIGNMENT', 'MIDTERM'] as const).map((component, step) => ({
            schoolId, studentId: member.studentId, subjectId, academicYearId: schoolClass.academicYearId, semester: 1, component,
            score: 72 + ((index * 7 + offset * 5 + step * 3) % 25),
          })),
        ),
      ),
    });

    await tx.studentRecord.create({ data: { schoolId, studentId: student.id, kind: 'ACADEMIC', title: 'Peringkat 3 besar ulangan tengah semester', date: date(-30) } });
    await tx.applicant.createMany({
      data: [
        { schoolId, fullName: 'Calon Siswa Contoh Satu', previousSchool: 'SMP Contoh', parentName: 'Wali Contoh', parentPhone: '0800 0000 0001' },
        { schoolId, fullName: 'Calon Siswa Contoh Dua', previousSchool: 'MTs Contoh', status: 'VERIFIED' },
      ],
    });
    await tx.archiveDocument.create({ data: { schoolId, title: 'Notulen rapat awal tahun', category: 'Notulen', date: date(-120) } });
    await tx.book.createMany({
      data: [
        { schoolId, title: 'Matematika Dasar', author: 'Tim Contoh', gradeLevel: 10, linkUrl: 'https://example.com/buku/matematika' },
        { schoolId, title: 'Pemrograman Web', author: 'Tim Contoh', gradeLevel: 11, linkUrl: 'https://example.com/buku/web' },
        { schoolId, title: 'Panduan Literasi Sekolah', linkUrl: 'https://example.com/buku/literasi' },
      ],
    });
    await tx.canteenItem.createMany({
      data: [
        { schoolId, name: 'Nasi Goreng', price: 10000 },
        { schoolId, name: 'Mie Ayam', price: 9000 },
        { schoolId, name: 'Es Teh', price: 3000 },
        { schoolId, name: 'Roti Bakar', price: 7000, available: false },
      ],
    });
    const election = await tx.election.create({ data: { schoolId, title: 'Pemilihan Ketua OSIS', kind: 'CHAIR', startDate: date(-1), endDate: date(7) } });
    await tx.candidate.createMany({
      data: [
        { schoolId, electionId: election.id, name: 'Kandidat Contoh A', statement: 'Sekolah bersih dan tertib.' },
        { schoolId, electionId: election.id, name: 'Kandidat Contoh B', statement: 'Kegiatan siswa yang lebih beragam.' },
      ],
    });
    await tx.counselingTicket.create({ data: { schoolId, studentId: student.id, topic: 'Cara membagi waktu belajar', message: 'Saya ingin saran mengatur jadwal belajar dan kegiatan.' } });
    for (const [name, schedule] of [['Pramuka', 'Jumat 14.00'], ['Futsal', 'Sabtu 15.00']]) {
      const club = await tx.extracurricular.create({ data: { schoolId, name, schedule, coach: 'Pembina Contoh' } });
      if (name === 'Pramuka') await tx.extracurricularMember.create({ data: { schoolId, extracurricularId: club.id, studentId: student.id } });
    }
    await tx.achievement.create({ data: { schoolId, title: 'Juara 1 Lomba Robotik Tingkat Kabupaten Cirebon', holder: 'Tim TKJ (data contoh)', level: 'Kabupaten', date: date(-20) } });
    await tx.schoolRule.createMany({
      data: [
        { schoolId, position: 1, title: 'Kehadiran', body: 'Siswa hadir sebelum pelajaran dimulai.' },
        { schoolId, position: 2, title: 'Seragam', body: 'Mengenakan seragam sesuai jadwal.' },
        { schoolId, position: 3, title: 'Kebersihan', body: 'Menjaga kebersihan kelas dan lingkungan.' },
      ],
    });
    await tx.partnership.create({ data: { schoolId, partnerName: 'PT Mitra Contoh', kind: 'Praktik kerja industri', startDate: date(-90) } });
    await tx.bill.createMany({ data: classmates.map((member) => ({ schoolId, studentId: member.studentId, title: 'SPP bulan ini', amount: 150000, dueDate: date(10) })) });
    await tx.schoolSetting.create({ data: { schoolId, examCardTitle: 'Kartu Peserta Ujian', examCardNote: 'Bawa kartu ini ke ruang ujian.', examCardSigner: 'Kepala Sekolah (contoh)' } });
  });
}
