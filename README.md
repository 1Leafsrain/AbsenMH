# School Management Platform

Platform manajemen sekolah multi-tenant dengan target awal 10.000 siswa. Nama proyek masih sementara.

**Status: fondasi MVP 1 berjalan secara lokal.** Belum siap produksi. Belum ada load test, jadi belum ada klaim kapasitas.

## Yang sudah ada

- Login dengan sesi cookie, logout, perpanjang sesi, ganti sekolah/peran.
- Super Admin: daftar, buat, dan tangguhkan sekolah.
- Admin Sekolah: profil sekolah, siswa, wali, guru, tahun ajaran, kelas, penempatan siswa, log aktivitas.
- Guru: melihat kelas dan siswa perwaliannya. Siswa: profil sendiri. Orang tua/wali: data anaknya.
- Isolasi antar sekolah di API dan di PostgreSQL (Row Level Security), dengan tes otomatis.

- Tampilan mengikuti desain "Absensi MH": sidebar, banner, dan dashboard per peran. Menu dan kartu yang fiturnya belum dibuat ditandai "Segera hadir" ([status fitur](docs/requirements/absensi-mh.md)).

## Yang belum ada

Lupa/reset kata sandi, MFA, impor siswa, pengaturan dan modul sekolah, undangan akun lintas sekolah, memilih wali yang sudah ada dari UI, tes end-to-end (Playwright), CI, load test (k6), deployment, serta RFID/absensi, CBT, nilai, keuangan, dan modul lainnya. Rinciannya di [docs/requirements](docs/requirements/README.md).

## Menjalankan di komputer lokal

Butuh Node.js 24 atau lebih baru (diuji pada 26.8.1), pnpm 12.11.2, dan Docker Desktop yang sedang berjalan. Semua perintah dijalankan dari folder root.

Pertama kali:

```powershell
pnpm install
```

```powershell
pnpm setup:env
```

```powershell
pnpm db:up
```

```powershell
pnpm db:migrate
```

```powershell
pnpm db:seed
```

Menjalankan aplikasi (dua terminal terpisah):

```powershell
pnpm dev:api
```

```powershell
pnpm dev:web
```

- Web: <http://localhost:3000>. Pakai `localhost`, bukan `127.0.0.1`, karena API menolak origin selain `WEB_ORIGIN`.
- Dokumentasi API (OpenAPI, hanya non-produksi): <http://127.0.0.1:3001/docs>.

Hentikan database dengan `pnpm db:down` (data tetap tersimpan di volume Docker).

## Akun contoh

Data sintetis, hanya untuk lokal. Kata sandinya sama untuk semua akun: nilai `SEED_PASSWORD` di `backend/.env` (dibuat acak oleh `pnpm setup:env`, tidak masuk Git).

| Peran | SMA Contoh Nusantara | SMA Contoh Harapan |
|---|---|---|
| Admin Sekolah | `admin@nusantara.test` | `admin@harapan.test` |
| Guru | `guru@nusantara.test` | `guru@harapan.test` |
| Siswa | `siswa@nusantara.test` | `siswa@harapan.test` |
| Orang tua/wali | `ortu@nusantara.test` | `ortu@harapan.test` |

Super Admin: `superadmin@contoh.test`. Sekolah contoh untuk desain, SMK As-Salafiyah Cirebon (siswanya sintetis), memakai akhiran `@salafiyah.test`.

Setelah menarik perubahan baru, jalankan lagi `pnpm db:migrate` dan `pnpm db:seed`.

## Tes dan build

```powershell
pnpm test
```

```powershell
pnpm build
```

`pnpm test` memakai database terpisah `school_test` dan mengosongkannya setiap kali jalan. Hentikan `pnpm dev:api` sebelum `pnpm build`, karena build menghapus folder `backend/dist` yang sedang dipakai.

## Struktur

| Folder | Isi |
|---|---|
| `backend/` | API NestJS, skema dan migrasi Prisma, tes |
| `frontend/` | Aplikasi web Next.js |
| `infrastructure/` | PostgreSQL lokal (Docker Compose) |
| `scripts/` | Skrip pengembangan |
| `tests/` | Tes end-to-end dan load lintas aplikasi (masih kosong) |
| `docs/` | [Kebutuhan](docs/requirements/README.md), [arsitektur](docs/architecture/README.md), [database](docs/database/README.md), [API](docs/api/README.md) |
| `.claude/skills/` | Skill Claude Code tingkat proyek |

## Claude Code

Jalankan Claude Code dari folder root proyek ini agar skill proyek terbaca. Aturan proyek ada di [CLAUDE.md](CLAUDE.md). Asal dan lisensi skill ada di [.claude/skills/SOURCES.md](.claude/skills/SOURCES.md).

## Kolaborasi (dua developer)

Satu branch per perubahan, review oleh developer lain sebelum merge ke `main`. Remote Git belum dikonfigurasi. Lisensi proyek belum ditentukan.
