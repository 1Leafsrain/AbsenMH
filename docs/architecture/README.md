# Arsitektur

Baseline: **Modular Monolith** multi-tenant. Satu codebase backend, dengan worker sebagai proses kedua bila diperlukan.

```
Browser -> Next.js (/api/v1 diteruskan) -> NestJS API (/v1) -> PostgreSQL
```

Sudah ada: web, API, dan database (fondasi MVP 1, lokal). Rencana yang belum ada: worker dengan outbox, perangkat RFID, deployment, PostgreSQL managed.

## Modul backend (`backend/src/`)

| Folder | Tanggung jawab |
|---|---|
| `auth/` | Login, sesi, guard akses, akun |
| `platform/` | Pengelolaan sekolah oleh Super Admin |
| `school/` | Profil, ringkasan, audit log sekolah |
| `students/` | Siswa, wali, tampilan siswa dan orang tua |
| `academics/` | Tahun ajaran, kelas, penempatan, guru |
| `bulletin/` | Pengumuman dan agenda |
| `files/` | Unggah dan unduh berkas, hak akses berkas |
| `modules/` | Modul sekolah (pembelajaran, ujian, nilai, absensi, administrasi, layanan) |
| `database/` | Akses database dengan scope tenant |
| `audit/`, `common/` | Audit log, amplop respons, validasi |

- ADR: [decisions/](decisions/)
- Keputusan terbuka: [open-decisions.md](open-decisions.md)
- Laporan load test nantinya disimpan di `performance/`.
