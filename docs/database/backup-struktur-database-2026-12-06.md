# Backup struktur database

Dibuat: 2026-12-06 23:14 (WIB). Sumber: database `school` yang berjalan di lokal (PostgreSQL 17.12).

Isi berkas ini adalah **struktur** (tabel, kolom, constraint, indeks, RLS, hak akses) dan jumlah baris per tabel. **Tidak ada isi data** dan tidak ada kata sandi. Untuk salinan data yang bisa dipulihkan, gunakan `pg_dump` (lihat bagian akhir).

Sumber kebenaran tetap `backend/prisma/schema.prisma` dan `backend/prisma/migrations/`.

## Migrasi yang sudah diterapkan

| Migrasi | Selesai (UTC) |
|---|---|
| `0001_init` | 2026-12-04 18:26 |
| `0002_tenant_security` | 2026-12-04 18:26 |
| `0003_school_motto` | 2026-12-04 18:50 |
| `0004_bulletin` | 2026-12-04 22:46 |
| `0005_school_modules` | 2026-12-04 23:02 |
| `0006_development` | 2026-12-05 20:30 |
| `0007_attendance` | 2026-12-05 22:22 |

## Tipe enum

- `ApplicantStatus`: REGISTERED, VERIFIED, ACCEPTED, REJECTED
- `AttendanceStatus`: PRESENT, LATE, SICK, EXCUSED, ABSENT
- `Audience`: ALL, TEACHER, STUDENT, GUARDIAN
- `BillStatus`: UNPAID, PAID
- `ElectionKind`: CHAIR, FAVORITE_TEACHER
- `EventCategory`: ACTIVITY, MEETING, EXAM, HOLIDAY
- `FilePurpose`: STUDENT_PHOTO, ATTACHMENT, SUBMISSION, PAYMENT_PROOF
- `GradeComponent`: ASSIGNMENT, MIDTERM, FINAL
- `LeaveKind`: SICK, EXCUSED
- `LoanStatus`: REQUESTED, BORROWED, RETURNED, REJECTED, CANCELLED
- `MaterialKind`: MATERIAL, ASSIGNMENT, MODULE
- `OrderStatus`: PENDING, READY, COMPLETED, CANCELLED
- `QuestionKind`: CHOICE, ESSAY
- `RecordKind`: ACADEMIC, NON_ACADEMIC
- `Relationship`: FATHER, MOTHER, OTHER
- `ReviewStatus`: PENDING, APPROVED, REJECTED
- `Role`: SCHOOL_ADMIN, TEACHER, STUDENT, GUARDIAN
- `SchoolStatus`: ACTIVE, SUSPENDED
- `StudentStatus`: ACTIVE, GRADUATED, TRANSFERRED, INACTIVE
- `UserStatus`: ACTIVE, DISABLED

## Ringkasan tabel

| Tabel | RLS | Jumlah baris |
|---|---|---|
| `_prisma_migrations` | tidak ada (tabel global) | 7 |
| `academic_years` | ENABLE + FORCE | 3 |
| `achievements` | ENABLE + FORCE | 1 |
| `agenda_events` | ENABLE + FORCE | 6 |
| `announcements` | ENABLE + FORCE | 5 |
| `applicants` | ENABLE + FORCE | 2 |
| `archive_documents` | ENABLE + FORCE | 1 |
| `attendance_marks` | ENABLE + FORCE | 0 |
| `audit_logs` | ENABLE + FORCE | 28 |
| `bills` | ENABLE + FORCE | 3 |
| `book_loans` | ENABLE + FORCE | 0 |
| `books` | ENABLE + FORCE | 3 |
| `candidates` | ENABLE + FORCE | 2 |
| `canteen_items` | ENABLE + FORCE | 4 |
| `canteen_order_items` | ENABLE + FORCE | 0 |
| `canteen_orders` | ENABLE + FORCE | 0 |
| `class_students` | ENABLE + FORCE | 17 |
| `classes` | ENABLE + FORCE | 6 |
| `counseling_tickets` | ENABLE + FORCE | 1 |
| `election_voters` | ENABLE + FORCE | 0 |
| `elections` | ENABLE + FORCE | 1 |
| `essay_scores` | ENABLE + FORCE | 0 |
| `exam_attempts` | ENABLE + FORCE | 0 |
| `exam_questions` | ENABLE + FORCE | 10 |
| `exam_sessions` | ENABLE + FORCE | 0 |
| `exams` | ENABLE + FORCE | 2 |
| `extracurricular_members` | ENABLE + FORCE | 1 |
| `extracurriculars` | ENABLE + FORCE | 2 |
| `files` | ENABLE + FORCE | 0 |
| `grades` | ENABLE + FORCE | 12 |
| `guardians` | ENABLE + FORCE | 4 |
| `leave_requests` | ENABLE + FORCE | 0 |
| `lessons` | ENABLE + FORCE | 24 |
| `majors` | ENABLE + FORCE | 0 |
| `materials` | ENABLE + FORCE | 3 |
| `memberships` | ENABLE + FORCE | 12 |
| `notification_reads` | ENABLE + FORCE | 0 |
| `partnerships` | ENABLE + FORCE | 1 |
| `payment_confirmations` | ENABLE + FORCE | 0 |
| `questions` | ENABLE + FORCE | 5 |
| `report_notes` | ENABLE + FORCE | 0 |
| `school_rules` | ENABLE + FORCE | 3 |
| `school_settings` | ENABLE + FORCE | 1 |
| `schools` | tidak ada (tabel global) | 3 |
| `sessions` | tidak ada (tabel global) | 15 |
| `student_guardians` | ENABLE + FORCE | 4 |
| `student_records` | ENABLE + FORCE | 1 |
| `students` | ENABLE + FORCE | 17 |
| `subjects` | ENABLE + FORCE | 4 |
| `submissions` | ENABLE + FORCE | 0 |
| `teachers` | ENABLE + FORCE | 4 |
| `users` | tidak ada (tabel global) | 13 |

# Rincian tabel

## `_prisma_migrations`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | character varying(36) | tidak |  |
| `checksum` | character varying(64) | tidak |  |
| `finished_at` | timestamp with time zone | ya |  |
| `migration_name` | character varying(255) | tidak |  |
| `logs` | text | ya |  |
| `rolled_back_at` | timestamp with time zone | ya |  |
| `started_at` | timestamp with time zone | tidak | `now()` |
| `applied_steps_count` | integer | tidak | `0` |

**Constraint**

- `_prisma_migrations_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX _prisma_migrations_pkey ON public._prisma_migrations USING btree (id)`

**Hak role `school_app`**: tidak ada


## `academic_years`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `name` | text | tidak |  |
| `start_date` | date | tidak |  |
| `end_date` | date | tidak |  |
| `is_active` | boolean | tidak | `false` |

**Constraint**

- `academic_years_dates`: CHECK ((end_date > start_date))
- `academic_years_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `academic_years_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX academic_years_one_active ON public.academic_years USING btree (school_id) WHERE is_active`
- `CREATE UNIQUE INDEX academic_years_pkey ON public.academic_years USING btree (id)`
- `CREATE UNIQUE INDEX academic_years_school_id_id_key ON public.academic_years USING btree (school_id, id)`
- `CREATE UNIQUE INDEX academic_years_school_id_name_key ON public.academic_years USING btree (school_id, name)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`; WITH CHECK `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `achievements`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `title` | text | tidak |  |
| `holder` | text | tidak |  |
| `level` | text | ya |  |
| `description` | text | ya |  |
| `date` | date | tidak |  |
| `student_id` | uuid | ya |  |

**Constraint**

- `achievements_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `achievements_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE
- `achievements_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX achievements_pkey ON public.achievements USING btree (id)`
- `CREATE INDEX achievements_school_id_date_idx ON public.achievements USING btree (school_id, date)`
- `CREATE UNIQUE INDEX achievements_school_id_id_key ON public.achievements USING btree (school_id, id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `agenda_events`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `title` | text | tidak |  |
| `description` | text | ya |  |
| `location` | text | ya |  |
| `category` | "EventCategory" | tidak |  |
| `audience` | "Audience" | tidak | `'ALL'::"Audience"` |
| `start_date` | date | tidak |  |
| `end_date` | date | tidak |  |
| `start_time` | text | ya |  |
| `end_time` | text | ya |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `attachment_file_id` | uuid | ya |  |
| `image_file_id` | uuid | ya |  |
| `remind_days` | integer | ya |  |
| `series_id` | uuid | ya |  |

**Constraint**

- `agenda_events_dates`: CHECK ((end_date >= start_date))
- `agenda_events_remind`: CHECK (((remind_days >= 0) AND (remind_days <= 30)))
- `agenda_events_times`: CHECK ((((start_time IS NULL) OR (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'::text)) AND ((end_time IS NULL) OR ((start_time IS NOT NULL) AND (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'::text)))))
- `agenda_events_school_id_attachment_file_id_fkey`: FOREIGN KEY (school_id, attachment_file_id) REFERENCES files(school_id, id) ON UPDATE CASCADE
- `agenda_events_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `agenda_events_school_id_image_file_id_fkey`: FOREIGN KEY (school_id, image_file_id) REFERENCES files(school_id, id) ON UPDATE CASCADE
- `agenda_events_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE INDEX agenda_events_attachment ON public.agenda_events USING btree (school_id, attachment_file_id) WHERE (attachment_file_id IS NOT NULL)`
- `CREATE INDEX agenda_events_image ON public.agenda_events USING btree (school_id, image_file_id) WHERE (image_file_id IS NOT NULL)`
- `CREATE UNIQUE INDEX agenda_events_pkey ON public.agenda_events USING btree (id)`
- `CREATE INDEX agenda_events_school_id_end_date_idx ON public.agenda_events USING btree (school_id, end_date)`
- `CREATE UNIQUE INDEX agenda_events_school_id_id_key ON public.agenda_events USING btree (school_id, id)`
- `CREATE INDEX agenda_events_school_id_series_id_idx ON public.agenda_events USING btree (school_id, series_id)`
- `CREATE INDEX agenda_events_school_id_start_date_id_idx ON public.agenda_events USING btree (school_id, start_date, id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `announcements`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `title` | text | tidak |  |
| `body` | text | tidak |  |
| `audience` | "Audience" | tidak | `'ALL'::"Audience"` |
| `important` | boolean | tidak | `false` |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `updated_at` | timestamp(3) without time zone | tidak |  |
| `attachment_file_id` | uuid | ya |  |
| `image_file_id` | uuid | ya |  |

**Constraint**

- `announcements_school_id_attachment_file_id_fkey`: FOREIGN KEY (school_id, attachment_file_id) REFERENCES files(school_id, id) ON UPDATE CASCADE
- `announcements_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `announcements_school_id_image_file_id_fkey`: FOREIGN KEY (school_id, image_file_id) REFERENCES files(school_id, id) ON UPDATE CASCADE
- `announcements_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE INDEX announcements_attachment ON public.announcements USING btree (school_id, attachment_file_id) WHERE (attachment_file_id IS NOT NULL)`
- `CREATE INDEX announcements_image ON public.announcements USING btree (school_id, image_file_id) WHERE (image_file_id IS NOT NULL)`
- `CREATE UNIQUE INDEX announcements_pkey ON public.announcements USING btree (id)`
- `CREATE INDEX announcements_school_id_created_at_id_idx ON public.announcements USING btree (school_id, created_at, id)`
- `CREATE UNIQUE INDEX announcements_school_id_id_key ON public.announcements USING btree (school_id, id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `applicants`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `full_name` | text | tidak |  |
| `birth_date` | date | ya |  |
| `previous_school` | text | ya |  |
| `parent_name` | text | ya |  |
| `parent_phone` | text | ya |  |
| `note` | text | ya |  |
| `status` | "ApplicantStatus" | tidak | `'REGISTERED'::"ApplicantStatus"` |
| `student_id` | uuid | ya |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `consent_at` | timestamp(3) without time zone | ya |  |
| `registration_code` | text | ya |  |

**Constraint**

- `applicants_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `applicants_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE
- `applicants_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX applicants_pkey ON public.applicants USING btree (id)`
- `CREATE INDEX applicants_school_id_created_at_idx ON public.applicants USING btree (school_id, created_at)`
- `CREATE UNIQUE INDEX applicants_school_id_id_key ON public.applicants USING btree (school_id, id)`
- `CREATE UNIQUE INDEX applicants_school_id_registration_code_key ON public.applicants USING btree (school_id, registration_code)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `archive_documents`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `title` | text | tidak |  |
| `category` | text | tidak |  |
| `description` | text | ya |  |
| `link_url` | text | ya |  |
| `date` | date | tidak |  |
| `file_id` | uuid | ya |  |

**Constraint**

- `archive_documents_school_id_file_id_fkey`: FOREIGN KEY (school_id, file_id) REFERENCES files(school_id, id) ON UPDATE CASCADE
- `archive_documents_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `archive_documents_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE INDEX archive_documents_file ON public.archive_documents USING btree (school_id, file_id) WHERE (file_id IS NOT NULL)`
- `CREATE UNIQUE INDEX archive_documents_pkey ON public.archive_documents USING btree (id)`
- `CREATE INDEX archive_documents_school_id_date_idx ON public.archive_documents USING btree (school_id, date)`
- `CREATE UNIQUE INDEX archive_documents_school_id_id_key ON public.archive_documents USING btree (school_id, id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `attendance_marks`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `class_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |
| `subject_id` | uuid | ya |  |
| `date` | date | tidak |  |
| `status` | "AttendanceStatus" | tidak |  |
| `note` | text | ya |  |
| `recorded_by_user_id` | uuid | tidak |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `updated_at` | timestamp(3) without time zone | tidak |  |

**Constraint**

- `attendance_marks_school_id_class_id_fkey`: FOREIGN KEY (school_id, class_id) REFERENCES classes(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `attendance_marks_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `attendance_marks_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `attendance_marks_school_id_subject_id_fkey`: FOREIGN KEY (school_id, subject_id) REFERENCES subjects(school_id, id) ON UPDATE CASCADE
- `attendance_marks_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX attendance_marks_one_per_day ON public.attendance_marks USING btree (school_id, student_id, date, subject_id) NULLS NOT DISTINCT`
- `CREATE UNIQUE INDEX attendance_marks_pkey ON public.attendance_marks USING btree (id)`
- `CREATE INDEX attendance_marks_school_id_class_id_date_idx ON public.attendance_marks USING btree (school_id, class_id, date)`
- `CREATE INDEX attendance_marks_school_id_date_idx ON public.attendance_marks USING btree (school_id, date)`
- `CREATE INDEX attendance_marks_school_id_subject_id_idx ON public.attendance_marks USING btree (school_id, subject_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `audit_logs`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | ya |  |
| `actor_user_id` | uuid | ya |  |
| `action` | text | tidak |  |
| `target_type` | text | ya |  |
| `target_id` | text | ya |  |
| `result` | text | tidak | `'success'::text` |
| `request_id` | text | ya |  |
| `ip` | text | ya |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |

**Constraint**

- `audit_logs_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX audit_logs_pkey ON public.audit_logs USING btree (id)`
- `CREATE INDEX audit_logs_school_id_created_at_idx ON public.audit_logs USING btree (school_id, created_at)`

**Kebijakan RLS**

- `audit_insert` (INSERT): USING `-`; WITH CHECK `((school_id IS NULL) OR (school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid))`
- `audit_read` (SELECT): USING `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`; WITH CHECK `-`

**Hak role `school_app`**: INSERT, SELECT


## `bills`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |
| `title` | text | tidak |  |
| `amount` | integer | tidak |  |
| `due_date` | date | tidak |  |
| `status` | "BillStatus" | tidak | `'UNPAID'::"BillStatus"` |
| `paid_at` | timestamp(3) without time zone | ya |  |
| `paid_note` | text | ya |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |

**Constraint**

- `bills_amount`: CHECK ((amount > 0))
- `bills_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `bills_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `bills_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX bills_pkey ON public.bills USING btree (id)`
- `CREATE UNIQUE INDEX bills_school_id_id_key ON public.bills USING btree (school_id, id)`
- `CREATE INDEX bills_school_id_status_due_date_idx ON public.bills USING btree (school_id, status, due_date)`
- `CREATE INDEX bills_school_id_student_id_idx ON public.bills USING btree (school_id, student_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `book_loans`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `book_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |
| `status` | "LoanStatus" | tidak | `'REQUESTED'::"LoanStatus"` |
| `requested_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `borrowed_on` | date | ya |  |
| `due_date` | date | ya |  |
| `returned_on` | date | ya |  |

**Constraint**

- `book_loans_school_id_book_id_fkey`: FOREIGN KEY (school_id, book_id) REFERENCES books(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `book_loans_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `book_loans_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `book_loans_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX book_loans_one_open ON public.book_loans USING btree (school_id, book_id, student_id) WHERE (status = ANY (ARRAY['REQUESTED'::"LoanStatus", 'BORROWED'::"LoanStatus"]))`
- `CREATE UNIQUE INDEX book_loans_pkey ON public.book_loans USING btree (id)`
- `CREATE INDEX book_loans_school_id_book_id_status_idx ON public.book_loans USING btree (school_id, book_id, status)`
- `CREATE UNIQUE INDEX book_loans_school_id_id_key ON public.book_loans USING btree (school_id, id)`
- `CREATE INDEX book_loans_school_id_status_requested_at_idx ON public.book_loans USING btree (school_id, status, requested_at)`
- `CREATE INDEX book_loans_school_id_student_id_idx ON public.book_loans USING btree (school_id, student_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `books`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `title` | text | tidak |  |
| `author` | text | ya |  |
| `description` | text | ya |  |
| `grade_level` | integer | ya |  |
| `link_url` | text | ya |  |
| `copies` | integer | tidak | `0` |
| `file_id` | uuid | ya |  |

**Constraint**

- `books_content`: CHECK (((copies >= 0) AND ((copies > 0) OR (link_url IS NOT NULL) OR (file_id IS NOT NULL))))
- `books_school_id_file_id_fkey`: FOREIGN KEY (school_id, file_id) REFERENCES files(school_id, id) ON UPDATE CASCADE
- `books_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `books_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE INDEX books_file ON public.books USING btree (school_id, file_id) WHERE (file_id IS NOT NULL)`
- `CREATE UNIQUE INDEX books_pkey ON public.books USING btree (id)`
- `CREATE INDEX books_school_id_grade_level_title_idx ON public.books USING btree (school_id, grade_level, title)`
- `CREATE UNIQUE INDEX books_school_id_id_key ON public.books USING btree (school_id, id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `candidates`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `election_id` | uuid | tidak |  |
| `name` | text | tidak |  |
| `statement` | text | ya |  |
| `votes` | integer | tidak | `0` |

**Constraint**

- `candidates_school_id_election_id_fkey`: FOREIGN KEY (school_id, election_id) REFERENCES elections(school_id, id) ON UPDATE CASCADE ON DELETE CASCADE
- `candidates_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX candidates_pkey ON public.candidates USING btree (id)`
- `CREATE INDEX candidates_school_id_election_id_idx ON public.candidates USING btree (school_id, election_id)`
- `CREATE UNIQUE INDEX candidates_school_id_id_key ON public.candidates USING btree (school_id, id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `canteen_items`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `name` | text | tidak |  |
| `price` | integer | tidak |  |
| `description` | text | ya |  |
| `available` | boolean | tidak | `true` |

**Constraint**

- `canteen_items_price`: CHECK ((price >= 0))
- `canteen_items_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `canteen_items_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX canteen_items_pkey ON public.canteen_items USING btree (id)`
- `CREATE UNIQUE INDEX canteen_items_school_id_id_key ON public.canteen_items USING btree (school_id, id)`
- `CREATE INDEX canteen_items_school_id_name_idx ON public.canteen_items USING btree (school_id, name)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `canteen_order_items`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `school_id` | uuid | tidak |  |
| `order_id` | uuid | tidak |  |
| `position` | integer | tidak |  |
| `name` | text | tidak |  |
| `price` | integer | tidak |  |
| `quantity` | integer | tidak |  |

**Constraint**

- `canteen_order_items_values`: CHECK (((price >= 0) AND ((quantity >= 1) AND (quantity <= 20))))
- `canteen_order_items_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `canteen_order_items_school_id_order_id_fkey`: FOREIGN KEY (school_id, order_id) REFERENCES canteen_orders(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `canteen_order_items_pkey`: PRIMARY KEY (school_id, order_id, "position")

**Indeks**

- `CREATE UNIQUE INDEX canteen_order_items_pkey ON public.canteen_order_items USING btree (school_id, order_id, "position")`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT


## `canteen_orders`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `user_id` | uuid | tidak |  |
| `orderer_name` | text | tidak |  |
| `status` | "OrderStatus" | tidak | `'PENDING'::"OrderStatus"` |
| `total` | integer | tidak |  |
| `note` | text | ya |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `updated_at` | timestamp(3) without time zone | tidak |  |

**Constraint**

- `canteen_orders_total`: CHECK ((total >= 0))
- `canteen_orders_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `canteen_orders_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX canteen_orders_pkey ON public.canteen_orders USING btree (id)`
- `CREATE UNIQUE INDEX canteen_orders_school_id_id_key ON public.canteen_orders USING btree (school_id, id)`
- `CREATE INDEX canteen_orders_school_id_status_created_at_idx ON public.canteen_orders USING btree (school_id, status, created_at)`
- `CREATE INDEX canteen_orders_school_id_user_id_created_at_idx ON public.canteen_orders USING btree (school_id, user_id, created_at)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `class_students`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `class_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |
| `start_date` | date | tidak | `CURRENT_TIMESTAMP` |
| `end_date` | date | ya |  |

**Constraint**

- `class_students_school_id_class_id_fkey`: FOREIGN KEY (school_id, class_id) REFERENCES classes(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `class_students_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `class_students_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX class_students_one_active ON public.class_students USING btree (school_id, student_id) WHERE (end_date IS NULL)`
- `CREATE UNIQUE INDEX class_students_pkey ON public.class_students USING btree (id)`
- `CREATE INDEX class_students_school_id_class_id_idx ON public.class_students USING btree (school_id, class_id)`
- `CREATE INDEX class_students_school_id_student_id_idx ON public.class_students USING btree (school_id, student_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`; WITH CHECK `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `classes`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `academic_year_id` | uuid | tidak |  |
| `name` | text | tidak |  |
| `grade_level` | integer | tidak |  |
| `homeroom_teacher_id` | uuid | ya |  |
| `major_id` | uuid | ya |  |

**Constraint**

- `classes_grade_level`: CHECK (((grade_level >= 1) AND (grade_level <= 12)))
- `classes_school_id_academic_year_id_fkey`: FOREIGN KEY (school_id, academic_year_id) REFERENCES academic_years(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `classes_school_id_homeroom_teacher_id_fkey`: FOREIGN KEY (school_id, homeroom_teacher_id) REFERENCES teachers(school_id, id) ON UPDATE CASCADE
- `classes_school_id_major_id_fkey`: FOREIGN KEY (school_id, major_id) REFERENCES majors(school_id, id) ON UPDATE CASCADE
- `classes_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE INDEX classes_major ON public.classes USING btree (school_id, major_id) WHERE (major_id IS NOT NULL)`
- `CREATE UNIQUE INDEX classes_pkey ON public.classes USING btree (id)`
- `CREATE UNIQUE INDEX classes_school_id_academic_year_id_name_key ON public.classes USING btree (school_id, academic_year_id, name)`
- `CREATE INDEX classes_school_id_homeroom_teacher_id_idx ON public.classes USING btree (school_id, homeroom_teacher_id)`
- `CREATE UNIQUE INDEX classes_school_id_id_key ON public.classes USING btree (school_id, id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`; WITH CHECK `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `counseling_tickets`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |
| `topic` | text | tidak |  |
| `message` | text | tidak |  |
| `reply` | text | ya |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `replied_at` | timestamp(3) without time zone | ya |  |

**Constraint**

- `counseling_tickets_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `counseling_tickets_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `counseling_tickets_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX counseling_tickets_pkey ON public.counseling_tickets USING btree (id)`
- `CREATE INDEX counseling_tickets_school_id_created_at_idx ON public.counseling_tickets USING btree (school_id, created_at)`
- `CREATE UNIQUE INDEX counseling_tickets_school_id_id_key ON public.counseling_tickets USING btree (school_id, id)`
- `CREATE INDEX counseling_tickets_school_id_student_id_idx ON public.counseling_tickets USING btree (school_id, student_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `election_voters`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `school_id` | uuid | tidak |  |
| `election_id` | uuid | tidak |  |
| `user_id` | uuid | tidak |  |

**Constraint**

- `election_voters_school_id_election_id_fkey`: FOREIGN KEY (school_id, election_id) REFERENCES elections(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `election_voters_pkey`: PRIMARY KEY (school_id, election_id, user_id)

**Indeks**

- `CREATE UNIQUE INDEX election_voters_pkey ON public.election_voters USING btree (school_id, election_id, user_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT


## `elections`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `title` | text | tidak |  |
| `kind` | "ElectionKind" | tidak |  |
| `start_date` | date | tidak |  |
| `end_date` | date | tidak |  |

**Constraint**

- `elections_dates`: CHECK ((end_date >= start_date))
- `elections_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `elections_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX elections_pkey ON public.elections USING btree (id)`
- `CREATE INDEX elections_school_id_end_date_idx ON public.elections USING btree (school_id, end_date)`
- `CREATE UNIQUE INDEX elections_school_id_id_key ON public.elections USING btree (school_id, id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `essay_scores`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `school_id` | uuid | tidak |  |
| `attempt_id` | uuid | tidak |  |
| `question_id` | uuid | tidak |  |
| `score` | integer | tidak |  |
| `scored_by_user_id` | uuid | tidak |  |
| `updated_at` | timestamp(3) without time zone | tidak |  |

**Constraint**

- `essay_scores_range`: CHECK (((score >= 0) AND (score <= 100)))
- `essay_scores_school_id_attempt_id_fkey`: FOREIGN KEY (school_id, attempt_id) REFERENCES exam_attempts(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `essay_scores_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `essay_scores_school_id_question_id_fkey`: FOREIGN KEY (school_id, question_id) REFERENCES questions(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `essay_scores_pkey`: PRIMARY KEY (school_id, attempt_id, question_id)

**Indeks**

- `CREATE UNIQUE INDEX essay_scores_pkey ON public.essay_scores USING btree (school_id, attempt_id, question_id)`
- `CREATE INDEX essay_scores_school_id_question_id_idx ON public.essay_scores USING btree (school_id, question_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `exam_attempts`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `exam_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |
| `answers` | jsonb | tidak |  |
| `correct` | integer | tidak |  |
| `total` | integer | tidak |  |
| `score` | integer | tidak |  |
| `submitted_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `collected` | boolean | tidak | `false` |
| `essay_count` | integer | tidak | `0` |

**Constraint**

- `exam_attempts_school_id_exam_id_fkey`: FOREIGN KEY (school_id, exam_id) REFERENCES exams(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `exam_attempts_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `exam_attempts_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX exam_attempts_pkey ON public.exam_attempts USING btree (id)`
- `CREATE UNIQUE INDEX exam_attempts_school_id_exam_id_student_id_key ON public.exam_attempts USING btree (school_id, exam_id, student_id)`
- `CREATE UNIQUE INDEX exam_attempts_school_id_id_key ON public.exam_attempts USING btree (school_id, id)`
- `CREATE INDEX exam_attempts_school_id_student_id_idx ON public.exam_attempts USING btree (school_id, student_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT


## `exam_questions`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `school_id` | uuid | tidak |  |
| `exam_id` | uuid | tidak |  |
| `question_id` | uuid | tidak |  |
| `position` | integer | tidak |  |

**Constraint**

- `exam_questions_school_id_exam_id_fkey`: FOREIGN KEY (school_id, exam_id) REFERENCES exams(school_id, id) ON UPDATE CASCADE ON DELETE CASCADE
- `exam_questions_school_id_question_id_fkey`: FOREIGN KEY (school_id, question_id) REFERENCES questions(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `exam_questions_pkey`: PRIMARY KEY (school_id, exam_id, question_id)

**Indeks**

- `CREATE UNIQUE INDEX exam_questions_pkey ON public.exam_questions USING btree (school_id, exam_id, question_id)`
- `CREATE INDEX exam_questions_school_id_question_id_idx ON public.exam_questions USING btree (school_id, question_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `exam_sessions`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `school_id` | uuid | tidak |  |
| `exam_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |
| `started_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `last_seen_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `leave_count` | integer | tidak | `0` |
| `draft` | jsonb | tidak | `'{}'::jsonb` |

**Constraint**

- `exam_sessions_leaves`: CHECK ((leave_count >= 0))
- `exam_sessions_school_id_exam_id_fkey`: FOREIGN KEY (school_id, exam_id) REFERENCES exams(school_id, id) ON UPDATE CASCADE ON DELETE CASCADE
- `exam_sessions_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `exam_sessions_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `exam_sessions_pkey`: PRIMARY KEY (school_id, exam_id, student_id)

**Indeks**

- `CREATE UNIQUE INDEX exam_sessions_pkey ON public.exam_sessions USING btree (school_id, exam_id, student_id)`
- `CREATE INDEX exam_sessions_school_id_student_id_idx ON public.exam_sessions USING btree (school_id, student_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `exams`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `title` | text | tidak |  |
| `subject_id` | uuid | tidak |  |
| `class_id` | uuid | tidak |  |
| `date` | date | tidak |  |
| `start_time` | text | tidak |  |
| `end_time` | text | tidak |  |
| `token` | text | tidak |  |
| `author_user_id` | uuid | tidak |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |

**Constraint**

- `exams_window`: CHECK ((end_time > start_time))
- `exams_school_id_class_id_fkey`: FOREIGN KEY (school_id, class_id) REFERENCES classes(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `exams_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `exams_school_id_subject_id_fkey`: FOREIGN KEY (school_id, subject_id) REFERENCES subjects(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `exams_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX exams_pkey ON public.exams USING btree (id)`
- `CREATE INDEX exams_school_id_class_id_date_idx ON public.exams USING btree (school_id, class_id, date)`
- `CREATE UNIQUE INDEX exams_school_id_id_key ON public.exams USING btree (school_id, id)`
- `CREATE INDEX exams_school_id_subject_id_idx ON public.exams USING btree (school_id, subject_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `extracurricular_members`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `school_id` | uuid | tidak |  |
| `extracurricular_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |

**Constraint**

- `extracurricular_members_school_id_extracurricular_id_fkey`: FOREIGN KEY (school_id, extracurricular_id) REFERENCES extracurriculars(school_id, id) ON UPDATE CASCADE ON DELETE CASCADE
- `extracurricular_members_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `extracurricular_members_pkey`: PRIMARY KEY (school_id, extracurricular_id, student_id)

**Indeks**

- `CREATE UNIQUE INDEX extracurricular_members_pkey ON public.extracurricular_members USING btree (school_id, extracurricular_id, student_id)`
- `CREATE INDEX extracurricular_members_school_id_student_id_idx ON public.extracurricular_members USING btree (school_id, student_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `extracurriculars`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `name` | text | tidak |  |
| `description` | text | ya |  |
| `schedule` | text | ya |  |
| `coach` | text | ya |  |

**Constraint**

- `extracurriculars_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `extracurriculars_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX extracurriculars_pkey ON public.extracurriculars USING btree (id)`
- `CREATE UNIQUE INDEX extracurriculars_school_id_id_key ON public.extracurriculars USING btree (school_id, id)`
- `CREATE UNIQUE INDEX extracurriculars_school_id_name_key ON public.extracurriculars USING btree (school_id, name)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `files`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `purpose` | "FilePurpose" | tidak |  |
| `name` | text | tidak |  |
| `mime` | text | tidak |  |
| `size` | integer | tidak |  |
| `content` | bytea | tidak |  |
| `owner_user_id` | uuid | tidak |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |

**Constraint**

- `files_size`: CHECK (((size > 0) AND (size <= 5242880) AND (octet_length(content) = size)))
- `files_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `files_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX files_pkey ON public.files USING btree (id)`
- `CREATE UNIQUE INDEX files_school_id_id_key ON public.files USING btree (school_id, id)`
- `CREATE INDEX files_school_id_owner_user_id_created_at_idx ON public.files USING btree (school_id, owner_user_id, created_at)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT


## `grades`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |
| `subject_id` | uuid | tidak |  |
| `academic_year_id` | uuid | tidak |  |
| `semester` | integer | tidak |  |
| `component` | "GradeComponent" | tidak |  |
| `score` | integer | tidak |  |
| `updated_at` | timestamp(3) without time zone | tidak |  |

**Constraint**

- `grades_range`: CHECK ((((score >= 0) AND (score <= 100)) AND (semester = ANY (ARRAY[1, 2]))))
- `grades_school_id_academic_year_id_fkey`: FOREIGN KEY (school_id, academic_year_id) REFERENCES academic_years(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `grades_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `grades_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `grades_school_id_subject_id_fkey`: FOREIGN KEY (school_id, subject_id) REFERENCES subjects(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `grades_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX grades_pkey ON public.grades USING btree (id)`
- `CREATE INDEX grades_school_id_academic_year_id_semester_idx ON public.grades USING btree (school_id, academic_year_id, semester)`
- `CREATE UNIQUE INDEX grades_school_id_student_id_subject_id_academic_year_id_sem_key ON public.grades USING btree (school_id, student_id, subject_id, academic_year_id, semester, component)`
- `CREATE INDEX grades_school_id_subject_id_idx ON public.grades USING btree (school_id, subject_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `guardians`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `user_id` | uuid | ya |  |
| `full_name` | text | tidak |  |
| `phone` | text | ya |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |

**Constraint**

- `guardians_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `guardians_user_id_fkey`: FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
- `guardians_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX guardians_pkey ON public.guardians USING btree (id)`
- `CREATE UNIQUE INDEX guardians_school_id_id_key ON public.guardians USING btree (school_id, id)`
- `CREATE UNIQUE INDEX guardians_school_id_user_id_key ON public.guardians USING btree (school_id, user_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`; WITH CHECK `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `leave_requests`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |
| `kind` | "LeaveKind" | tidak |  |
| `start_date` | date | tidak |  |
| `end_date` | date | tidak |  |
| `reason` | text | tidak |  |
| `status` | "ReviewStatus" | tidak | `'PENDING'::"ReviewStatus"` |
| `requested_by_user_id` | uuid | tidak |  |
| `reviewed_by_user_id` | uuid | ya |  |
| `reviewed_at` | timestamp(3) without time zone | ya |  |
| `review_note` | text | ya |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |

**Constraint**

- `leave_requests_range`: CHECK (((end_date >= start_date) AND ((end_date - start_date) < 31)))
- `leave_requests_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `leave_requests_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `leave_requests_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX leave_requests_pkey ON public.leave_requests USING btree (id)`
- `CREATE UNIQUE INDEX leave_requests_school_id_id_key ON public.leave_requests USING btree (school_id, id)`
- `CREATE INDEX leave_requests_school_id_status_created_at_idx ON public.leave_requests USING btree (school_id, status, created_at)`
- `CREATE INDEX leave_requests_school_id_student_id_start_date_idx ON public.leave_requests USING btree (school_id, student_id, start_date)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `lessons`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `class_id` | uuid | tidak |  |
| `subject_id` | uuid | tidak |  |
| `teacher_id` | uuid | tidak |  |
| `weekday` | integer | tidak |  |
| `start_time` | text | tidak |  |
| `end_time` | text | tidak |  |
| `room` | text | ya |  |

**Constraint**

- `lessons_slot`: CHECK ((((weekday >= 1) AND (weekday <= 7)) AND (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'::text) AND (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'::text) AND (end_time > start_time)))
- `lessons_school_id_class_id_fkey`: FOREIGN KEY (school_id, class_id) REFERENCES classes(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `lessons_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `lessons_school_id_subject_id_fkey`: FOREIGN KEY (school_id, subject_id) REFERENCES subjects(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `lessons_school_id_teacher_id_fkey`: FOREIGN KEY (school_id, teacher_id) REFERENCES teachers(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `lessons_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX lessons_pkey ON public.lessons USING btree (id)`
- `CREATE INDEX lessons_school_id_class_id_weekday_idx ON public.lessons USING btree (school_id, class_id, weekday)`
- `CREATE UNIQUE INDEX lessons_school_id_id_key ON public.lessons USING btree (school_id, id)`
- `CREATE INDEX lessons_school_id_subject_id_idx ON public.lessons USING btree (school_id, subject_id)`
- `CREATE INDEX lessons_school_id_teacher_id_weekday_idx ON public.lessons USING btree (school_id, teacher_id, weekday)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `majors`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `code` | text | tidak |  |
| `name` | text | tidak |  |

**Constraint**

- `majors_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `majors_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX majors_pkey ON public.majors USING btree (id)`
- `CREATE UNIQUE INDEX majors_school_id_code_key ON public.majors USING btree (school_id, code)`
- `CREATE UNIQUE INDEX majors_school_id_id_key ON public.majors USING btree (school_id, id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `materials`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `kind` | "MaterialKind" | tidak |  |
| `title` | text | tidak |  |
| `description` | text | ya |  |
| `link_url` | text | ya |  |
| `due_date` | date | ya |  |
| `subject_id` | uuid | tidak |  |
| `class_id` | uuid | ya |  |
| `author_user_id` | uuid | tidak |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `file_id` | uuid | ya |  |

**Constraint**

- `materials_school_id_class_id_fkey`: FOREIGN KEY (school_id, class_id) REFERENCES classes(school_id, id) ON UPDATE CASCADE
- `materials_school_id_file_id_fkey`: FOREIGN KEY (school_id, file_id) REFERENCES files(school_id, id) ON UPDATE CASCADE
- `materials_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `materials_school_id_subject_id_fkey`: FOREIGN KEY (school_id, subject_id) REFERENCES subjects(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `materials_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE INDEX materials_file ON public.materials USING btree (school_id, file_id) WHERE (file_id IS NOT NULL)`
- `CREATE UNIQUE INDEX materials_pkey ON public.materials USING btree (id)`
- `CREATE INDEX materials_school_id_class_id_idx ON public.materials USING btree (school_id, class_id)`
- `CREATE UNIQUE INDEX materials_school_id_id_key ON public.materials USING btree (school_id, id)`
- `CREATE INDEX materials_school_id_subject_id_idx ON public.materials USING btree (school_id, subject_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `memberships`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `user_id` | uuid | tidak |  |
| `role` | "Role" | tidak |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |

**Constraint**

- `memberships_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `memberships_user_id_fkey`: FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `memberships_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX memberships_pkey ON public.memberships USING btree (id)`
- `CREATE UNIQUE INDEX memberships_school_id_user_id_role_key ON public.memberships USING btree (school_id, user_id, role)`
- `CREATE INDEX memberships_user_id_idx ON public.memberships USING btree (user_id)`

**Kebijakan RLS**

- `own_memberships` (SELECT): USING `(user_id = (NULLIF(current_setting('app.user_id'::text, true), ''::text))::uuid)`; WITH CHECK `-`
- `tenant_isolation` (ALL): USING `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`; WITH CHECK `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `notification_reads`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `school_id` | uuid | tidak |  |
| `user_id` | uuid | tidak |  |
| `key` | text | tidak |  |
| `read_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |

**Constraint**

- `notification_reads_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `notification_reads_pkey`: PRIMARY KEY (school_id, user_id, key)

**Indeks**

- `CREATE UNIQUE INDEX notification_reads_pkey ON public.notification_reads USING btree (school_id, user_id, key)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT


## `partnerships`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `partner_name` | text | tidak |  |
| `kind` | text | ya |  |
| `description` | text | ya |  |
| `link_url` | text | ya |  |
| `start_date` | date | tidak |  |
| `end_date` | date | ya |  |

**Constraint**

- `partnerships_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `partnerships_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX partnerships_pkey ON public.partnerships USING btree (id)`
- `CREATE UNIQUE INDEX partnerships_school_id_id_key ON public.partnerships USING btree (school_id, id)`
- `CREATE INDEX partnerships_school_id_start_date_idx ON public.partnerships USING btree (school_id, start_date)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `payment_confirmations`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `bill_id` | uuid | tidak |  |
| `file_id` | uuid | tidak |  |
| `note` | text | ya |  |
| `status` | "ReviewStatus" | tidak | `'PENDING'::"ReviewStatus"` |
| `submitted_by_user_id` | uuid | tidak |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `reviewed_at` | timestamp(3) without time zone | ya |  |
| `review_note` | text | ya |  |

**Constraint**

- `payment_confirmations_school_id_bill_id_fkey`: FOREIGN KEY (school_id, bill_id) REFERENCES bills(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `payment_confirmations_school_id_file_id_fkey`: FOREIGN KEY (school_id, file_id) REFERENCES files(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `payment_confirmations_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `payment_confirmations_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE INDEX payment_confirmations_file ON public.payment_confirmations USING btree (school_id, file_id)`
- `CREATE UNIQUE INDEX payment_confirmations_one_pending ON public.payment_confirmations USING btree (school_id, bill_id) WHERE (status = 'PENDING'::"ReviewStatus")`
- `CREATE UNIQUE INDEX payment_confirmations_pkey ON public.payment_confirmations USING btree (id)`
- `CREATE INDEX payment_confirmations_school_id_bill_id_idx ON public.payment_confirmations USING btree (school_id, bill_id)`
- `CREATE UNIQUE INDEX payment_confirmations_school_id_id_key ON public.payment_confirmations USING btree (school_id, id)`
- `CREATE INDEX payment_confirmations_school_id_status_created_at_idx ON public.payment_confirmations USING btree (school_id, status, created_at)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `questions`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `subject_id` | uuid | tidak |  |
| `grade_level` | integer | tidak |  |
| `prompt` | text | tidak |  |
| `option_a` | text | ya |  |
| `option_b` | text | ya |  |
| `option_c` | text | ya |  |
| `option_d` | text | ya |  |
| `answer` | text | ya |  |
| `author_user_id` | uuid | tidak |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `kind` | "QuestionKind" | tidak | `'CHOICE'::"QuestionKind"` |

**Constraint**

- `questions_shape`: CHECK ((((grade_level >= 1) AND (grade_level <= 12)) AND (((kind = 'CHOICE'::"QuestionKind") AND (num_nulls(option_a, option_b, option_c, option_d, answer) = 0) AND (answer = ANY (ARRAY['A'::text, 'B'::text, 'C'::text, 'D'::text]))) OR ((kind = 'ESSAY'::"QuestionKind") AND (num_nonnulls(option_a, option_b, option_c, option_d, answer) = 0)))))
- `questions_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `questions_school_id_subject_id_fkey`: FOREIGN KEY (school_id, subject_id) REFERENCES subjects(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `questions_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX questions_pkey ON public.questions USING btree (id)`
- `CREATE UNIQUE INDEX questions_school_id_id_key ON public.questions USING btree (school_id, id)`
- `CREATE INDEX questions_school_id_subject_id_idx ON public.questions USING btree (school_id, subject_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `report_notes`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `school_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |
| `academic_year_id` | uuid | tidak |  |
| `semester` | integer | tidak |  |
| `note` | text | tidak |  |
| `updated_at` | timestamp(3) without time zone | tidak |  |

**Constraint**

- `report_notes_semester`: CHECK ((semester = ANY (ARRAY[1, 2])))
- `report_notes_school_id_academic_year_id_fkey`: FOREIGN KEY (school_id, academic_year_id) REFERENCES academic_years(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `report_notes_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `report_notes_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `report_notes_pkey`: PRIMARY KEY (school_id, student_id, academic_year_id, semester)

**Indeks**

- `CREATE UNIQUE INDEX report_notes_pkey ON public.report_notes USING btree (school_id, student_id, academic_year_id, semester)`
- `CREATE INDEX report_notes_school_id_academic_year_id_idx ON public.report_notes USING btree (school_id, academic_year_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `school_rules`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `position` | integer | tidak |  |
| `title` | text | tidak |  |
| `body` | text | tidak |  |

**Constraint**

- `school_rules_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `school_rules_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX school_rules_pkey ON public.school_rules USING btree (id)`
- `CREATE UNIQUE INDEX school_rules_school_id_id_key ON public.school_rules USING btree (school_id, id)`
- `CREATE INDEX school_rules_school_id_position_idx ON public.school_rules USING btree (school_id, "position")`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `school_settings`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `school_id` | uuid | tidak |  |
| `exam_card_title` | text | ya |  |
| `exam_card_note` | text | ya |  |
| `exam_card_signer` | text | ya |  |
| `passing_score` | integer | ya |  |
| `payment_info` | text | ya |  |
| `ppdb_note` | text | ya |  |
| `ppdb_open` | boolean | tidak | `false` |
| `report_signer` | text | ya |  |
| `weight_assignment` | integer | ya |  |
| `weight_final` | integer | ya |  |
| `weight_midterm` | integer | ya |  |

**Constraint**

- `school_settings_weights`: CHECK ((((num_nonnulls(weight_assignment, weight_midterm, weight_final) = 0) OR ((num_nulls(weight_assignment, weight_midterm, weight_final) = 0) AND (weight_assignment >= 0) AND (weight_midterm >= 0) AND (weight_final >= 0) AND (((weight_assignment + weight_midterm) + weight_final) = 100))) AND ((passing_score IS NULL) OR ((passing_score >= 0) AND (passing_score <= 100)))))
- `school_settings_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `school_settings_pkey`: PRIMARY KEY (school_id)

**Indeks**

- `CREATE UNIQUE INDEX school_settings_pkey ON public.school_settings USING btree (school_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `schools`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `code` | text | tidak |  |
| `name` | text | tidak |  |
| `address` | text | ya |  |
| `timezone` | text | tidak | `'Asia/Jakarta'::text` |
| `status` | "SchoolStatus" | tidak | `'ACTIVE'::"SchoolStatus"` |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `motto` | text | ya |  |

**Constraint**

- `schools_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX schools_code_key ON public.schools USING btree (code)`
- `CREATE UNIQUE INDEX schools_pkey ON public.schools USING btree (id)`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `sessions`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `user_id` | uuid | tidak |  |
| `token_hash` | text | tidak |  |
| `active_membership_id` | uuid | ya |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `expires_at` | timestamp(3) without time zone | tidak |  |
| `revoked_at` | timestamp(3) without time zone | ya |  |

**Constraint**

- `sessions_user_id_fkey`: FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE
- `sessions_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX sessions_pkey ON public.sessions USING btree (id)`
- `CREATE UNIQUE INDEX sessions_token_hash_key ON public.sessions USING btree (token_hash)`
- `CREATE INDEX sessions_user_id_idx ON public.sessions USING btree (user_id)`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `student_guardians`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `school_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |
| `guardian_id` | uuid | tidak |  |
| `relationship` | "Relationship" | tidak |  |
| `is_primary` | boolean | tidak | `false` |

**Constraint**

- `student_guardians_school_id_guardian_id_fkey`: FOREIGN KEY (school_id, guardian_id) REFERENCES guardians(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `student_guardians_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `student_guardians_pkey`: PRIMARY KEY (school_id, student_id, guardian_id)

**Indeks**

- `CREATE UNIQUE INDEX student_guardians_pkey ON public.student_guardians USING btree (school_id, student_id, guardian_id)`
- `CREATE INDEX student_guardians_school_id_guardian_id_idx ON public.student_guardians USING btree (school_id, guardian_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`; WITH CHECK `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `student_records`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |
| `kind` | "RecordKind" | tidak |  |
| `title` | text | tidak |  |
| `description` | text | ya |  |
| `date` | date | tidak |  |

**Constraint**

- `student_records_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `student_records_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `student_records_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX student_records_pkey ON public.student_records USING btree (id)`
- `CREATE UNIQUE INDEX student_records_school_id_id_key ON public.student_records USING btree (school_id, id)`
- `CREATE INDEX student_records_school_id_student_id_idx ON public.student_records USING btree (school_id, student_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `students`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `user_id` | uuid | ya |  |
| `student_number` | text | tidak |  |
| `full_name` | text | tidak |  |
| `birth_date` | date | ya |  |
| `status` | "StudentStatus" | tidak | `'ACTIVE'::"StudentStatus"` |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `photo_file_id` | uuid | ya |  |

**Constraint**

- `students_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `students_school_id_photo_file_id_fkey`: FOREIGN KEY (school_id, photo_file_id) REFERENCES files(school_id, id) ON UPDATE CASCADE
- `students_user_id_fkey`: FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
- `students_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE INDEX students_photo ON public.students USING btree (school_id, photo_file_id) WHERE (photo_file_id IS NOT NULL)`
- `CREATE UNIQUE INDEX students_pkey ON public.students USING btree (id)`
- `CREATE INDEX students_school_id_full_name_id_idx ON public.students USING btree (school_id, full_name, id)`
- `CREATE UNIQUE INDEX students_school_id_id_key ON public.students USING btree (school_id, id)`
- `CREATE UNIQUE INDEX students_school_id_student_number_key ON public.students USING btree (school_id, student_number)`
- `CREATE UNIQUE INDEX students_school_id_user_id_key ON public.students USING btree (school_id, user_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`; WITH CHECK `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `subjects`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `code` | text | tidak |  |
| `name` | text | tidak |  |

**Constraint**

- `subjects_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `subjects_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX subjects_pkey ON public.subjects USING btree (id)`
- `CREATE UNIQUE INDEX subjects_school_id_code_key ON public.subjects USING btree (school_id, code)`
- `CREATE UNIQUE INDEX subjects_school_id_id_key ON public.subjects USING btree (school_id, id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: DELETE, INSERT, SELECT, UPDATE


## `submissions`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `material_id` | uuid | tidak |  |
| `student_id` | uuid | tidak |  |
| `text` | text | ya |  |
| `file_id` | uuid | ya |  |
| `submitted_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |
| `score` | integer | ya |  |
| `feedback` | text | ya |  |
| `graded_at` | timestamp(3) without time zone | ya |  |
| `graded_by_user_id` | uuid | ya |  |

**Constraint**

- `submissions_content`: CHECK ((((text IS NOT NULL) OR (file_id IS NOT NULL)) AND ((score IS NULL) OR ((score >= 0) AND (score <= 100)))))
- `submissions_school_id_file_id_fkey`: FOREIGN KEY (school_id, file_id) REFERENCES files(school_id, id) ON UPDATE CASCADE
- `submissions_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `submissions_school_id_material_id_fkey`: FOREIGN KEY (school_id, material_id) REFERENCES materials(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `submissions_school_id_student_id_fkey`: FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON UPDATE CASCADE ON DELETE RESTRICT
- `submissions_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE INDEX submissions_file ON public.submissions USING btree (school_id, file_id) WHERE (file_id IS NOT NULL)`
- `CREATE UNIQUE INDEX submissions_pkey ON public.submissions USING btree (id)`
- `CREATE UNIQUE INDEX submissions_school_id_id_key ON public.submissions USING btree (school_id, id)`
- `CREATE UNIQUE INDEX submissions_school_id_material_id_student_id_key ON public.submissions USING btree (school_id, material_id, student_id)`
- `CREATE INDEX submissions_school_id_student_id_idx ON public.submissions USING btree (school_id, student_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`; WITH CHECK `(school_id = ( SELECT (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid AS "nullif"))`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `teachers`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `school_id` | uuid | tidak |  |
| `user_id` | uuid | ya |  |
| `employee_number` | text | tidak |  |
| `full_name` | text | tidak |  |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |

**Constraint**

- `teachers_school_id_fkey`: FOREIGN KEY (school_id) REFERENCES schools(id) ON UPDATE CASCADE ON DELETE RESTRICT
- `teachers_user_id_fkey`: FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
- `teachers_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX teachers_pkey ON public.teachers USING btree (id)`
- `CREATE UNIQUE INDEX teachers_school_id_employee_number_key ON public.teachers USING btree (school_id, employee_number)`
- `CREATE UNIQUE INDEX teachers_school_id_id_key ON public.teachers USING btree (school_id, id)`
- `CREATE UNIQUE INDEX teachers_school_id_user_id_key ON public.teachers USING btree (school_id, user_id)`

**Kebijakan RLS**

- `tenant_isolation` (ALL): USING `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`; WITH CHECK `(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


## `users`

| Kolom | Tipe | Boleh kosong | Bawaan |
|---|---|---|---|
| `id` | uuid | tidak |  |
| `email` | text | tidak |  |
| `password_hash` | text | tidak |  |
| `full_name` | text | tidak |  |
| `status` | "UserStatus" | tidak | `'ACTIVE'::"UserStatus"` |
| `is_platform_admin` | boolean | tidak | `false` |
| `created_at` | timestamp(3) without time zone | tidak | `CURRENT_TIMESTAMP` |

**Constraint**

- `users_email_lowercase`: CHECK ((email = lower(email)))
- `users_pkey`: PRIMARY KEY (id)

**Indeks**

- `CREATE UNIQUE INDEX users_email_key ON public.users USING btree (email)`
- `CREATE UNIQUE INDEX users_pkey ON public.users USING btree (id)`

**Hak role `school_app`**: INSERT, SELECT, UPDATE


---

# Cadangan data (bukan bagian berkas ini)

Berkas ini hanya struktur. Untuk salinan data yang bisa dipulihkan, jalankan dari PowerShell (Docker Desktop dan database harus menyala):

```powershell
docker exec school-management-platform-db-1 pg_dump -U postgres -d school -Fc -f /tmp/school.dump
```

```powershell
docker cp school-management-platform-db-1:/tmp/school.dump $HOME\Documents\school-2026-12-06.dump
```

Memulihkan ke database kosong:

```powershell
docker cp $HOME\Documents\school-2026-12-06.dump school-management-platform-db-1:/tmp/school.dump
```

```powershell
docker exec school-management-platform-db-1 pg_restore -U postgres -d school --clean --if-exists /tmp/school.dump
```

Catatan:

- Simpan berkas `.dump` di luar repositori dan **jangan di-commit**. Isinya data pribadi (di lokal ini data sintetis, tetapi kebiasaannya harus sama untuk produksi), termasuk hash kata sandi dan sesi.
- Backup produksi harus dienkripsi dan uji pulihnya dilakukan berkala. Itu belum ada (lihat [README database](README.md), bagian "Belum ada").
- Role `school_owner` dan `school_app` dibuat oleh skrip inisialisasi Docker, bukan oleh dump ini. Pastikan keduanya ada sebelum memulihkan ke server lain.
