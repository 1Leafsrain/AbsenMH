# ADR 0014: Data guru lewat template Excel, dan absensi guru tidak dipakai

- Status: Proposed (diterapkan di kode, menunggu persetujuan tim, 2026-12-08)
- Mengubah sebagian [ADR 0011](0011-security-devices-conduct.md) (absensi guru) dan melengkapi [ADR 0013](0013-lesson-check-in.md) (penunjukan wali kelas).
- Penomoran rencana bergeser lagi: bank soal memakai ADR 0015 (migrasi `0013`, lihat [ADR 0015](0015-question-papers.md)), jenis ujian memakai ADR 0016 (migrasi `0014` dan `0015`, lihat [ADR 0016](0016-exam-kinds.md)), penugasan guru menjadi ADR 0017 (migrasi `0016`), pembina ekskul menjadi ADR 0018 (migrasi `0017`).

## Konteks

Pemilik proyek menyampaikan pada 2026-12-08, setelah berbicara dengan klien:

- **Jenjang sekolah** hanya SMP dan SMA, tanpa SD. Ini berlaku untuk setup awal sekolah, yang dikerjakan paling akhir (keputusan terbuka #21).
- **Absensi guru tidak dibutuhkan**, karena kehadiran guru sudah dicatat oleh sistem kedinasan. Aplikasi fokus ke siswa.
- **Yang dibutuhkan untuk guru:**
  - memasukkan data guru, termasuk lewat template Excel yang benar-benar bisa dipakai untuk mengisi database;
  - menugaskan mata pelajaran (rencana penugasan guru);
  - menunjuk pembina ekstrakurikuler (rencana pembina ekskul);
  - menunjuk wali kelas ([ADR 0013](0013-lesson-check-in.md)).

Sebelumnya, halaman Data Guru hanya bisa menambah guru satu per satu dan tidak bisa mengubah data guru.

## Keputusan

| Area | Yang diterapkan | Batas yang disengaja |
|---|---|---|
| Absensi guru | **Disembunyikan dari tampilan** lewat `TEACHER_ATTENDANCE = false` di `frontend/lib/features.ts`:<ul><li>menu dan halaman Absensi Guru;</li><li>pilihan pemilik "Guru" saat mendaftarkan dan menyaring kartu.</li></ul>**Yang tetap ada:** tabel `teacher_attendance`, endpoint, jalur ketukan kartu guru, dan tesnya (ADR 0011). Mengubah sakelar ke `true` mengembalikan layarnya. | Kartu guru yang sudah terdaftar masih mencatat kehadiran bila ditempel di gerbang. Di data lokal saat ini tidak ada kartu guru. Menghapus fitur ini dari backend dan database butuh migrasi yang menghapus data, jadi ditunda sampai tim memutuskan. |
| Daftar guru | `GET /v1/teachers` (Admin) kini juga memberi email akun (bila ada) dan kelas tahun ajaran aktif yang diwalikan.<br>Halaman Data Guru (`/guru`) menampilkan tabel dengan pencarian. | Tanpa paging. Jumlah guru per sekolah diperkirakan ratusan paling banyak. |
| Ubah guru | `PUT /v1/teachers/:id` `{ employeeNumber, fullName }` (Admin), diaudit `teacher.update`.<br>NIP yang sudah dipakai guru lain → 409. Nama akun login ikut berganti. Guru sekolah lain → 404. | Email akun belum bisa diubah. Belum ada hapus atau nonaktifkan guru. |
| Impor dari Excel | **Template** (`template-impor-guru.xlsx`, dibuat di browser oleh `frontend/lib/teacher-files.ts`): lembar Guru dengan kolom `nip`, `nama`, `email` (opsional), plus lembar Petunjuk. Kolom NIP berformat teks, supaya NIP 18 digit tidak dibulatkan Excel.<br>**Pembaca:** NIP yang sudah dirusak Excel (misalnya `1.98001012005011E+17`) ditolak dengan pesan cara memperbaikinya. CSV dengan kolom yang sama juga diterima.<br>**Server:** `POST /v1/teachers/import` (Admin), maksimal 300 baris. Semua baris atau tidak sama sekali. Setiap baris yang salah disebut nomornya: NIP kosong, kembar, atau sudah terdaftar; nama kosong; email tidak valid, kembar, atau sudah dipakai akun lain. Diaudit `teacher.import`. | Batas 300 baris karena hash kata sandi butuh sekitar 0,1 detik per akun (sekitar 0,05 detik bila paralel). |
| Semua berkas Excel aplikasi | **Semua unduhan berformat .xlsx**, dibuat di browser oleh `frontend/lib/xlsx.ts`:<ul><li>template impor siswa;</li><li>template impor guru;</li><li>daftar kartu;</li><li>akun guru baru;</li><li>rekap absen, yang sebelumnya CSV. Kini berisi lembar Rekap (angka sebagai angka, persentase tanpa tanda %) dan lembar Keterangan (sekolah, kelas, absensi, periode).</li></ul>**Dropdown kelas:** kolom `kelas` di template siswa (baris 2–501) hanya menerima kelas dari lembar "Daftar Kelas" (kelas tahun ajaran aktif saat template diunduh). Ketikan yang tidak ada di daftar ditolak Excel dengan pesan. Daftarnya dirujuk lewat nama `Pilihan_1_3` supaya jalan di Excel 2007 ke atas. Bila sekolah belum punya kelas, dropdown tidak dipasang.<br>**Rumus:** nama dan isi lain ditulis sebagai teks, tidak pernah sebagai rumus, jadi nilai seperti `=1+1` tidak dijalankan. | **Data yang ditempel (paste) tidak dicek dropdown**, begitu juga kelas yang sudah dihapus setelah template diunduh. Server tetap menolak kelas yang tidak ada ("Kelas … tidak ada pada tahun ajaran aktif").<br>**Impor masih menerima CSV** dengan kolom yang sama, untuk data dari sistem lain. |
| Akun guru dari impor | **Baris dengan email** mendapat akun login peran Guru dan kata sandi awal acak: 14 karakter tanpa huruf atau angka yang mirip (0/O, 1/l/I), sekitar 81 bit.<br>**Penyimpanan:** hanya hash (scrypt) yang disimpan. Kata sandi tidak masuk audit maupun log.<br>**Penyerahan:** kata sandi dikembalikan **satu kali** di jawaban impor. Halaman menawarkan unduhan `akun-guru-baru-<tanggal>.xlsx` dengan petunjuk untuk membagikannya secara pribadi lalu menghapus berkasnya. | **Belum ada kewajiban ganti kata sandi saat login pertama**; guru diminta menggantinya sendiri di Pengaturan Akun.<br>**Berkas berisi kata sandi** ada di komputer admin sampai dihapus. |

## Konsekuensi

- Tidak ada migrasi.
- Rute guru pindah dari `AcademicsController` ke `TeachersController` (`backend/src/academics/teachers.controller.ts`). Alamatnya tetap sama.
- **Tes:** `backend/test/teachers.spec.ts` (dua sekolah) mencakup:
  - daftar guru: email, kelas perwalian, dan isolasi sekolah;
  - impor yang ditolak seluruhnya dengan daftar baris yang salah;
  - batas baris;
  - impor yang berhasil: akun dibuat dan login dengan kata sandi awal berhasil;
  - hanya hash yang tersimpan dan audit tanpa kata sandi;
  - hak akses per peran;
  - NIP yang sama di sekolah lain;
  - ubah guru: 409 untuk NIP bentrok dan 404 dari sekolah lain.
- **Uji template di Node:** template ditulis, diisi, lalu dibaca lagi. NIP 18 digit tetap utuh, dan NIP yang rusak tertangkap.
- **Uji di Microsoft Excel desktop (2026-12-08), dengan data contoh:**
  - semua berkas terbuka tanpa perbaikan;
  - dropdown kelas aktif di D2–D501 dan tidak ada di D502;
  - kelas yang dipilih dianggap sah, sedangkan typo "X IPA1" ditandai tidak sah;
  - `=1+1` di rekap tampil sebagai teks.

  Berkas siswa dan guru yang diisi lalu disimpan oleh Excel terbaca kembali oleh pembaca aplikasi: NIS `00123` dan NIP 18 digit tetap utuh, dan tanggal `31/12/2010` menjadi `2010-12-31`.
- **Belum dicoba:** LibreOffice, Google Sheets, dan Excel di ponsel.

## Alternatif yang ditolak

- **Impor tanpa akun, akun dibuat satu per satu.** Ditolak karena terlalu lambat untuk puluhan guru di awal tahun ajaran.
- **Admin mengetik kata sandi awal per baris di Excel.** Ditolak, karena kata sandi akan tersimpan di template yang beredar dan cenderung seragam.
- **Menghapus absensi guru dari backend sekarang.** Ditunda. Butuh migrasi yang menghapus tabel dan data, padahal menyembunyikannya sudah cukup untuk kebutuhan saat ini.
- **Pustaka Excel.** Ditolak seperti di ADR 0012: penulis dan pembaca .xlsx buatan sendiri sudah cukup untuk teks dan angka.
