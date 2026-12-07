# Uji beban pertama: 1.000 sampai 10.000 pengguna aktif (satu laptop)

- Tanggal: 2026-12-07
- Commit: `8d36052` ditambah berkas `loadtest/` yang belum di-commit (skrip k6, seed sintetis)
- Status: hasil pengukuran, **bukan** klaim kapasitas

## Kesimpulan singkat

**Hasil ini tidak mendukung klaim bahwa platform melayani 10.000 siswa**, dan juga tidak membuktikan sebaliknya. Semua komponen (k6, API, PostgreSQL) berbagi satu laptop, jadi angka absolut tidak bisa dipakai untuk memperkirakan server produksi. Yang berguna dari uji ini adalah **bentuk** perilakunya:

1. Satu proses API Node habis di satu inti CPU pada sekitar 140 permintaan/detik beban campuran. Pada 1.000 pengguna aktif sekaligus, p95 sekitar 5,2 detik (di atas usulan SLO 500 ms).
2. Empat proses API (model sederhana dari beberapa instans di belakang load balancer) lolos usulan SLO pada 1.000 pengguna aktif: baca p95 263 ms, tulis p95 382 ms.
3. Pada 2.000 pengguna aktif dan seterusnya, waktu respons naik ke detik dan muncul HTTP 500 `Unable to start a transaction in the given time`.
4. Pada 10.000 pengguna aktif bersamaan, 77,7% permintaan gagal. Tidak ada proses API yang mati.

## Lingkungan

| Hal | Nilai |
|---|---|
| Mesin | Laptop Intel i5-12450H (8 inti, 12 thread), RAM 15,7 GB, Windows 11 |
| Yang berjalan bersamaan | k6 v2.4.0, 1 sampai 4 proses API, PostgreSQL 17 (Docker), alat pantau |
| API | NestJS build produksi (`NODE_ENV=production`), 1 proses per port (3002 sampai 3005) |
| Database | `school_load`, terpisah dari `school` dan `school_test`; peran `school_app` (tanpa BYPASSRLS), RLS aktif |
| Frontend | **Tidak diuji.** Hanya API |
| Lewat tunnel / internet | Tidak. Semua lewat 127.0.0.1 |

## Volume data (sintetis, bukan data nyata)

1 sekolah, 10.000 siswa, 300 kelas, 300 guru, 3.000 wali, sekitar 660.000 baris absensi (1 Sep sampai 4 Des 2026, hari sekolah), 240.000 nilai semester 1, 40 pengumuman, 10 menu kantin. Sesi sudah dibuat dengan token yang diketahui skrip, jadi uji tidak diawali puluhan ribu pemeriksaan kata sandi.

Hanya **satu sekolah**: tidak menguji kemiringan antar sekolah besar dan kecil.

## Model beban

Seluruh pengguna aktif dibagi: 70% siswa, 20% wali, 9% guru, 1% admin. Setiap orang menjalankan satu urutan aksi, lalu jeda berpikir 3 sampai 12 detik, diulang.

- Siswa: buka aplikasi (me, ringkasan absensi, notifikasi, pengumuman), lalu salah satu dari nilai, ujian, menu kantin, pesanan, buat pesanan kantin (10%), atau ajukan izin (5%).
- Wali: ringkasan absensi, notifikasi, nilai, izin.
- Guru: daftar kelas, buka absensi harian, simpan absensi satu kelas, kadang lihat leger.
- Admin: daftar siswa, ringkasan, kelas, izin menunggu.

Tiap pengguna virtual memakai alamat klien sendiri (`X-Forwarded-For`) agar pembatas per IP tidak menjadi satu-satunya hal yang terukur. Berarti **pembatas laju (throttler) tidak ikut diuji**.

## Hasil

SLO yang dipakai adalah usulan awal dari skill performa (baca p95 < 500 ms, tulis p95 < 1 s, galat < 1%), belum disepakati tim.

| Skenario | Proses API | Pengguna aktif | Durasi | Permintaan/detik | Baca p50 / p95 / p99 | Tulis p95 | Gagal |
|---|---|---|---|---|---|---|---|
| load | 1 | 1.000 | 2m naik, 5m tahan | 139 | 2,58 s / 5,15 s / 5,73 s | 5,28 s | 0,1% |
| load | 4 | 1.000 | 2m naik, 5m tahan | 253 | 78 ms / 263 ms / 408 ms | 382 ms | 0,6%* |
| step | 4 | 2.000 | 30s naik, 90s tahan | 275 | 3,12 s / 4,31 s / 4,74 s | 4,48 s | 0,53% |
| step | 4 | 3.000 | 30s naik, 90s tahan | 304 | 5,59 s / 7,39 s / 7,67 s | 7,50 s | 2,51% |
| stress | 4 | 10.000 | 5m naik, 3m tahan | 702 | 6,32 s / 8,90 s / 9,77 s | 9,28 s | 77,7% |

\* Sebagian besar "gagal" pada baris 1.000 pengguna adalah jawaban 409 yang memang diharapkan (batas 3 pesanan menunggu, izin ganda), bukan galat aplikasi. Pada baris 1 proses hanya 62 dari 63.040 permintaan yang gagal. Rincian 409 vs lainnya per baris belum dipisahkan secara rapi di ringkasan.

Pada beban 3.000 pengguna, 1.076 dari 47.437 jawaban adalah HTTP 500. Pada beban 10.000, pembagian kode status (500, timeout, 4xx) **tidak** tercatat di ringkasan; hanya diketahui 77,7% gagal.

Sumber daya saat 10.000 pengguna: CPU sistem sekitar 98%, PostgreSQL sekitar 510 sampai 555% dari 1.200% (belum jenuh), 41 sampai 42 koneksi, RAM bebas turun dari 3,7 ke sekitar 3 GB (sempat mendekati 0,1 GB pada puncak lain).

### Kapasitas masuk (sign-in) dengan kata sandi

Hash scrypt (N=2^15) memakan sekitar 80 sampai 100 ms CPU per percobaan. Diukur dengan laju kedatangan tetap pada 4 proses API, 30 detik:

| Laju | Permintaan | p50 | p95 | p99 | Gagal |
|---|---|---|---|---|---|
| 20/detik | 600 | 90 ms | 98 ms | 110 ms | 0% |
| 60/detik | 1.804 | 199 ms | 1,31 s | 1,50 s | 0% |

Artinya sekitar 60 sign-in per detik sudah membuat 4 inti penuh. Sign-in serentak 10.000 siswa di jam masuk akan antre; ini belum diuji pada skala itu.

## Hambatan dan dugaan penyebab

Ditandai mana yang terukur dan mana yang masih dugaan.

- **Terukur:** satu proses Node jenuh di satu inti pada sekitar 140 permintaan/detik beban campuran; empat proses memberi sekitar 253 sampai 300 permintaan/detik. Penskalaan mendekati linear dari 1 ke 4 proses.
- **Terukur:** `/notifications` adalah endpoint paling berat (sekitar 96 permintaan/detik per proses pada probe kapasitas satu endpoint).
- **Terukur:** galat 500 yang berulang adalah `Transaction API error: Unable to start a transaction in the given time`, dari `Db.run()` (`backend/src/database/db.ts`).
- **Dugaan, belum dikonfirmasi:** `Db.run()` memakai `$transaction` interaktif dengan nilai bawaan Prisma (menunggu awal transaksi 2 detik) dan adapter `pg` dengan ukuran kolam bawaan (10 koneksi per proses; konsisten dengan 41 sampai 42 koneksi terlihat pada 4 proses). Saat event loop dan CPU jenuh, transaksi tidak sempat dimulai dalam 2 detik. PostgreSQL sendiri belum jenuh, jadi menambah koneksi belum tentu membantu: CPU mesin yang dipakai bersama k6 dan 4 proses Node tampaknya pembatas utama. Perlu diuji ulang di mesin terpisah sebelum mengubah apa pun.

## Batasan uji ini

- Satu laptop untuk semuanya; k6 sendiri memakai CPU dan RAM, apalagi pada 10.000 pengguna virtual.
- Hanya API, bukan Next.js dan render halaman.
- Satu sekolah, satu pola beban; tidak ada lonjakan (spike), rendam (soak), atau pembukaan nilai raport serentak.
- Model "beberapa instans" hanya beberapa proses di mesin yang sama, tanpa load balancer sungguhan.
- Jeda berpikir 3 sampai 12 detik adalah asumsi, bukan data pemakaian nyata. Faktor puncak belum disepakati dengan tim.
- Pembatas laju dilewati dengan alamat klien per pengguna.
- Tidak ada pengukuran query lambat (`pg_stat_statements`), kunci (lock), atau backlog pekerja.

## Yang perlu dilakukan sebelum ada klaim kapasitas

1. Sepakati model beban dengan tim: jumlah sekolah, sekolah terbesar, jendela kedatangan, puncak (absensi pagi, rilis nilai, jatuh tempo tagihan), dan faktor puncak. Sepakati SLO.
2. Jalankan ulang skenario yang sama di lingkungan uji terpisah (mesin API dan database terpisah dari generator beban).
3. Selidiki `/notifications` dan kemungkinan caching atau pagination, dan konfirmasi dugaan batas waktu transaksi dan ukuran kolam sebelum mengubah konfigurasi.
4. Aktifkan `pg_stat_statements` pada uji berikutnya untuk menemukan query yang paling mahal.
5. Ukur sign-in pada laju yang realistis untuk jam masuk dan tentukan apakah parameter scrypt atau pembatasan antrean perlu disesuaikan.
6. Lakukan skenario spike dan soak, dan uji dengan lebih dari satu sekolah.

## Cara mengulang

`loadtest/seed.sql` (hanya mau jalan di database bernama `school_load`), `loadtest/scenarios.js` (profil smoke, load, stress, step, login), dan `loadtest/capacity.js` (probe satu endpoint). Jangan arahkan ke produksi, tunnel, atau layanan pihak ketiga.
