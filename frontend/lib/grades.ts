// Names of the grade book columns and of the exam kinds that fill them.

/** The report card columns, in the order they are shown. */
export const gradeComponents = { ASSIGNMENT: 'Tugas', DAILY: 'Harian', MIDTERM: 'UTS', FINAL: 'UAS' } as const;
export type GradeComponent = keyof typeof gradeComponents;

/** What an exam counts for. Each kind fills the grade column of the same name. */
export const examKinds = { DAILY: 'Ujian Harian', MIDTERM: 'UTS', FINAL: 'UAS' } as const;
export type ExamKind = keyof typeof examKinds;
