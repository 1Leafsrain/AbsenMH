# Database

PostgreSQL dengan Prisma 7 ([ADR 0002](../architecture/decisions/0002-prisma-7.md)). Lokal memakai PostgreSQL 17 di Docker pada `127.0.0.1:5433`. Penyedia managed belum dipilih.

Sumber kebenaran: `backend/prisma/schema.prisma` dan `backend/prisma/migrations/`.

## Tabel

| Kelompok | Tabel |
|---|---|
| Global (tanpa RLS) | `schools`, `users`, `sessions` |
| Milik sekolah (RLS) | `memberships`, `students`, `guardians`, `student_guardians`, `teachers`, `academic_years`, `classes`, `class_students`, `announcements`, `agenda_events`, `subjects`, `lessons`, `materials`, `questions`, `exams`, `exam_questions`, `exam_attempts`, `grades`, `school_settings`, `student_records`, `applicants`, `archive_documents`, `books`, `canteen_items`, `elections`, `candidates`, `election_voters`, `counseling_tickets`, `extracurriculars`, `extracurricular_members`, `achievements`, `school_rules`, `partnerships`, `bills`, `files`, `majors`, `exam_sessions`, `essay_scores`, `report_notes`, `submissions`, `book_loans`, `payment_confirmations`, `canteen_orders`, `canteen_order_items`, `notification_reads`, `attendance_marks`, `leave_requests` |
| Audit (RLS, append-only) | `audit_logs` |

## Isolasi ([ADR 0003](../architecture/decisions/0003-tenant-isolation.md))

- Setiap tabel milik sekolah punya `school_id`; foreign key menyertakan `school_id`.
- RLS `ENABLE` + `FORCE`. Konteks diset per transaksi (`app.school_id`, `app.user_id`) lewat `Db.run`.
- Role `school_owner` menjalankan migrasi. Role `school_app` dipakai aplikasi: bukan superuser, tanpa `BYPASSRLS`.
- Hak `school_app` diberi per tabel (penghapusan lewat API dicatat di audit log):
  - `SELECT`, `INSERT` saja: `audit_logs`, `exam_attempts`, `election_voters`, `canteen_order_items`, `notification_reads` (jawaban ujian yang sudah dikumpulkan dan catatan pemilih tidak bisa diubah).
  - Tanpa `DELETE`: `attendance_marks`, `grades`, `school_settings`, `counseling_tickets`, `exam_sessions`, `essay_scores`, `report_notes`, `submissions`, `book_loans`, `payment_confirmations`, `canteen_orders`, dan tabel MVP 1 selain `student_guardians` dan `classes`.
  - `files`: `SELECT`, `INSERT`, `DELETE` (isi berkas tidak bisa diganti).
  - Dengan `DELETE`: `student_guardians`, `classes`, `majors`, `announcements`, `agenda_events`, dan tabel modul sekolah lainnya.
- `attendance_marks` unik per siswa, tanggal, dan mapel dengan `NULLS NOT DISTINCT` (mapel kosong = absen harian). Aturan itu ada di SQL migrasi, tidak terlihat di `schema.prisma`.
- `election_voters` dan `candidates.votes` sengaja tidak dihubungkan: pilihan pemilih tidak disimpan.

Tabel global tidak dilindungi RLS: kode yang membacanya harus membatasi hasil sendiri.

## Berkas

Isi berkas disimpan di kolom `bytea` pada `files` (maks. 5 MB per berkas, 500 MB per sekolah; [ADR 0008](../architecture/decisions/0008-school-modules-development.md)). Jangan memilih kolom `content` pada query daftar.

## Menambah tabel milik sekolah

1. Tambah `school_id` dan foreign key yang menyertakan tenant.
2. Di migrasi: `ENABLE` dan `FORCE ROW LEVEL SECURITY`, buat policy, beri grant seperlunya.
3. Tambah tes lintas sekolah di `backend/test/`.

## Belum ada

Backup dan uji restore, kebijakan retensi, connection pooler, analisis query pada data besar, pembersihan sesi kedaluwarsa.
