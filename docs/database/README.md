# Database

PostgreSQL dengan Prisma 7 ([ADR 0002](../architecture/decisions/0002-prisma-7.md)). Lokal memakai PostgreSQL 17 di Docker pada `127.0.0.1:5433`. Penyedia managed belum dipilih.

Sumber kebenaran: `backend/prisma/schema.prisma` dan `backend/prisma/migrations/`.

## Tabel

| Kelompok | Tabel |
|---|---|
| Global (tanpa RLS) | `schools`, `users`, `sessions` |
| Milik sekolah (RLS) | `memberships`, `students`, `guardians`, `student_guardians`, `teachers`, `academic_years`, `classes`, `class_students` |
| Audit (RLS, append-only) | `audit_logs` |

## Isolasi ([ADR 0003](../architecture/decisions/0003-tenant-isolation.md))

- Setiap tabel milik sekolah punya `school_id`; foreign key menyertakan `school_id`.
- RLS `ENABLE` + `FORCE`. Konteks diset per transaksi (`app.school_id`, `app.user_id`) lewat `Db.run`.
- Role `school_owner` menjalankan migrasi. Role `school_app` dipakai aplikasi: bukan superuser, tanpa `BYPASSRLS`.
- `school_app` tidak punya hak `DELETE` kecuali pada `student_guardians`; `audit_logs` hanya `SELECT` dan `INSERT`.

Tabel global tidak dilindungi RLS: kode yang membacanya harus membatasi hasil sendiri.

## Menambah tabel milik sekolah

1. Tambah `school_id` dan foreign key yang menyertakan tenant.
2. Di migrasi: `ENABLE` dan `FORCE ROW LEVEL SECURITY`, buat policy, beri grant seperlunya.
3. Tambah tes lintas sekolah di `backend/test/`.

## Belum ada

Backup dan uji restore, kebijakan retensi, connection pooler, analisis query pada data besar, pembersihan sesi kedaluwarsa.
