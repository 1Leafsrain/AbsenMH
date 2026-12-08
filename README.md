# School Management Platform

Platform manajemen sekolah multi-tenant dengan target awal 10.000 siswa. Nama proyek masih sementara.

**Status: fondasi MVP 1, modul sekolah, dan absensi manual berjalan secara lokal.** Belum siap produksi. Load test k6 sudah pernah dijalankan di laptop dan **tidak mendukung klaim kapasitas 10.000 siswa** ([laporan](docs/architecture/performance/2026-12-07-load-test-laptop.md)); fitur keamanan dan perangkat terbaru belum diukur.

## Yang sudah ada

- Login dengan sesi cookie, logout, perpanjang sesi, ganti sekolah/peran.
- Super Admin: daftar, buat, dan tangguhkan sekolah.
- Admin Sekolah: profil sekolah, siswa, wali, guru (termasuk impor dari template Excel dengan akun login), tahun ajaran, kelas, penempatan siswa, log aktivitas. Absensi guru tidak dicatat (memakai sistem kedinasan).
- Guru: melihat kelas dan siswa perwaliannya. Siswa: profil sendiri. Orang tua/wali: data anaknya.
- Isolasi antar sekolah di API dan di PostgreSQL (Row Level Security), dengan tes otomatis.
- Pengumuman dan agenda sekolah (kegiatan, rapat, ujian, hari libur): Admin Sekolah menulis, ubah, dan hapus; guru, siswa, dan orang tua membaca yang ditujukan kepada mereka. Tampil juga di dashboard.
- Kelas dan siswa: jurusan, ubah dan hapus kelas, foto siswa, impor siswa dari template Excel dengan pilihan kelas berupa dropdown (CSV juga diterima). Tiap siswa baru otomatis mendapat nomor kartu RFID, yang bisa diunduh sebagai Excel untuk dicetak atau ditulis ke kartu.
- Pembelajaran: mata pelajaran, jadwal pelajaran dan mengajar, materi dan tugas dengan berkas, pengumpulan dan penilaian tugas, modul guru.
- Ujian dan nilai: bank soal pilihan ganda dan esai, ujian bertoken dengan simpan otomatis, pantauan pengawas, penilaian esai, nilai ujian yang bisa disalin ke buku nilai, bobot nilai, leger, rapor siap cetak dengan kehadiran per semester (setelah admin mengisi awal semester 2), kartu ujian.
- Absensi: dicentang manual oleh guru (harian dan per mapel), sakit/izin dengan lampiran surat dan pembatalan setelah disetujui, riwayat koreksi absensi untuk staf, rekap dengan cetak dan unduhan Excel, lembar absen bulanan, kabar ke wali lewat tautan WhatsApp.
- Administrasi: data akademik dan non-akademik, kenaikan kelas, WhatsApp wali lewat tautan, PPDB dengan formulir publik, arsip, tagihan dengan unggah bukti bayar dan kuitansi.
- Layanan: e-perpustakaan dengan peminjaman, pesanan e-kantin dengan stok porsi, pemilihan digital, konseling, ekstrakurikuler, prestasi, tata tertib, kerja sama, notifikasi dengan tanda sudah dibaca, ganti kata sandi.
- Keamanan akun: verifikasi dua langkah (TOTP dan kode pemulihan; wajib untuk admin bila `MFA_ENFORCE=1`, bawaan di produksi), lupa kata sandi dan tautan reset yang dibuat admin. Di produksi wajib mengisi `MFA_ENCRYPTION_KEY` (32 byte base64) dan kunci itu tidak boleh hilang.
- Kartu RFID dan Face ID **simulasi**: pendaftaran perangkat dan kartu, ketukan mengisi absensi siswa dan guru, log ketukan. Absensi guru dan pelanggaran siswa. Batasnya di [ADR 0011](docs/architecture/decisions/0011-security-devices-conduct.md).
- Absensi gerbang **simulasi**: layar gerbang `/gerbang` untuk absen masuk dan pulang (nama, kelas, jurusan, jam; arah menurut jam), Monitor Gerbang untuk admin, dan antrean pesan WhatsApp ke wali saat tiba, terlambat, dan pulang yang diproses worker dengan pengirim simulasi. Batasnya di [ADR 0012](docs/architecture/decisions/0012-gate-attendance-and-guardian-outbox.md).
- Absen per pelajaran: bila sekolah mengizinkan (bawaan mati), siswa menekan Absen di menu Absen Kelas selama pelajaran berlangsung; bila tidak, guru pengajar mengisinya. Wali kelas ditunjuk di halaman Wali Kelas dan memegang absen harian kelasnya. Batasnya di [ADR 0013](docs/architecture/decisions/0013-lesson-check-in.md).
- Pengumuman dan agenda mendukung gambar dan lampiran; agenda bisa berulang dan punya pengingat.
- Batas tiap modul (pembayaran manual, tanpa pengiriman WhatsApp/email/push, berkas disimpan di database): [ADR 0007](docs/architecture/decisions/0007-school-modules-scope.md), [ADR 0008](docs/architecture/decisions/0008-school-modules-development.md), [ADR 0009](docs/architecture/decisions/0009-manual-attendance.md), [ADR 0010](docs/architecture/decisions/0010-narrow-modules-widened.md), dan [ADR 0011](docs/architecture/decisions/0011-security-devices-conduct.md).
- Tampilan mengikuti mockup SMK As-Salafiyah: sidebar, banner, dan dashboard admin, siswa, dan guru ([status fitur](docs/requirements/absensi-mh.md)). Menu "Semua Menu" memuat seluruh halaman per peran.
- **Data contoh:** di mode development, dashboard sekolah `SKAS` diisi angka, grafik, dan foto contoh dari mockup, berlabel "Data contoh". Itu bukan data database. Pengumuman, agenda, jadwal, prestasi, notifikasi, dan isi modul adalah data database (untuk `SKAS` diisi contoh sintetis oleh `pnpm db:seed`; contoh modul dilewati bila sekolah sudah punya mata pelajaran). Sekolah lain hanya menampilkan data asli. Di build produksi data contoh mati, kecuali `NEXT_PUBLIC_DEMO_DATA=1`.

## Yang belum ada

Perangkat RFID dan Face ID nyata (yang ada baru simulasi), pengiriman email untuk reset kata sandi, peran keuangan, payment gateway, pengiriman WhatsApp sungguhan (antrean pesan wali baru simulasi), email, dan push, mode ujian offline penuh, object storage dan pemindaian virus, undangan akun lintas sekolah, memilih wali yang sudah ada dari UI, tes end-to-end otomatis (Playwright), CI, dan deployment. Rinciannya di [docs/requirements](docs/requirements/README.md).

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

Terminal ketiga, bila antrean pesan wali perlu diproses (pengirimnya masih simulasi; tanpa worker pesan tetap berstatus Menunggu):

```powershell
pnpm dev:worker
```

- Web: <http://localhost:3000>. Pakai `localhost`, bukan `127.0.0.1`, karena API menolak origin selain `WEB_ORIGIN`.
- Layar gerbang: <http://localhost:3000/gerbang>, tanpa login. Hubungkan dengan token perangkat bermode "Pembaca asli atau layar gerbang" dari halaman Kartu & Perangkat Absensi.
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

Satu branch per perubahan, review oleh developer lain sebelum merge ke `main`. Remote Git: `origin` di GitHub (repo privat). Lisensi proyek belum ditentukan.
