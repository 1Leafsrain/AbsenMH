# ADR 0013: Absen mandiri siswa per pelajaran dan penunjukan wali kelas

- Status: Proposed (diterapkan di kode, menunggu persetujuan tim, 2026-12-08)
- Melanjutkan [ADR 0009](0009-manual-attendance.md) (absensi manual) dan [ADR 0012](0012-gate-attendance-and-guardian-outbox.md) (absensi gerbang).
- Penomoran rencana bergeser: hari sekolah memakai migrasi `0012` (ADR 0012), data guru memakai ADR 0014, penugasan guru menjadi migrasi `0013` dan ADR 0015, pembina ekskul menjadi migrasi `0014` dan ADR 0016. Diperbarui di [ADR 0015](0015-question-papers.md): bank soal memakai migrasi `0013`, dan [ADR 0016](0016-exam-kinds.md): jenis ujian memakai migrasi `0014` dan `0015`, jadi penugasan guru menjadi migrasi `0016` dan ADR 0017, pembina ekskul migrasi `0017` dan ADR 0018.

## Konteks

Setelah absen harian terisi dari kartu di gerbang (ADR 0012), pemilik proyek meminta pada 2026-12-08:

- **Menu.** "Absensi Siswa" dan "Monitor Gerbang" tidak lagi di menu utama admin, tetapi di grup "Absensi & Gerbang", supaya tidak dobel.
- **Wali kelas.** Guru bisa ditunjuk sebagai wali kelas, dan wali kelas mengisi absen harian secara manual bila perlu.
- **Absen per kelas oleh siswa.** Siswa login ke dashboardnya, memilih pelajaran yang sedang berjalan, lalu menekan Absen.
- **Sekolah yang melarang HP.** Guru pengajar mata pelajaran itu mengisi status siswa secara manual (Hadir, Sakit, Izin, Alpa).

Yang sudah ada sebelumnya:

- wali kelas sudah bisa dipilih di form tambah dan ubah kelas;
- wali kelas sudah memegang absen harian kelasnya, dan pengajar di jadwal sudah memegang absen per pelajaran (`PUT /attendance/roll`, ADR 0009);
- tanda dari guru sudah menggantikan tanda dari kartu.

Yang belum ada: siswa tidak bisa mencatat kehadirannya sendiri, dan tidak ada satu halaman untuk menunjuk wali kelas semua kelas sekaligus.

## Keputusan

| Area | Yang diterapkan | Batas yang disengaja |
|---|---|---|
| Saklar sekolah | **Kolom baru:** `school_settings.student_check_in`, bawaan `false`.<br>**Endpoint:** `GET, PUT /v1/settings/check-in` (Admin), diaudit `settings.check_in`.<br>**Halaman:** kotak centang di atas daftar hadir `/m/absensi` (Admin). | Satu saklar per sekolah, tidak per kelas atau per mata pelajaran. |
| Absen mandiri | **Endpoint:** `GET /v1/attendance/check-in` (Siswa) memberi pelajaran kelas aktifnya hari ini, keadaannya (`UPCOMING`, `OPEN`, `CLOSED`), dan tanda yang sudah tercatat. `POST /v1/attendance/check-in` `{ lessonId }` mencatat kehadiran.<br>**Jendela:** 10 menit sebelum jam mulai sampai jam selesai, menurut jam dan zona waktu sekolah.<br>**Status:** `LATE` bila lewat toleransi terlambat sekolah (`late_after_minutes`, yang juga dipakai gerbang) dihitung dari jam mulai pelajaran; selain itu `PRESENT`.<br>**Wajib hadir di sekolah dulu:** lihat baris "Pencegahan titip absen".<br>**Penolakan:** 403 bila saklar mati; 404 bila pelajaran bukan dari kelas siswa (termasuk sekolah lain); 400 bila bukan hari ini, di luar tahun ajaran, belum dibuka, sudah selesai, atau siswa belum tercatat hadir di sekolah.<br>**Tanda:** sumber baru `SELF` di enum `AttendanceSource`, dengan `arrived_at` = waktu absen. Satu tanda per siswa, mata pelajaran, dan hari (indeks unik yang sudah ada), jadi absen kedua tidak mengubah apa pun dan tanda guru tidak tertimpa.<br>**Audit:** `attendance.check_in` hanya saat tanda benar-benar dibuat.<br>**Halaman:** `/m/absen-kelas` (Siswa), diperbarui tiap menit; tautan dari menu utama siswa dan dari widget jadwal di dashboard siswa. | Hanya untuk pelajaran di jadwal (`lessons`). Tidak ada absen mandiri untuk absen harian; itu tetap dari kartu dan wali kelas. |
| Pencegahan titip absen | **Aturan:** absen pelajaran hanya diterima bila absen harian siswa hari itu tercatat Hadir atau Terlambat dan siswa belum tap pulang. Diperiksa di server pada `POST /attendance/check-in`; `GET` mengembalikan alasannya di `blocked` dan absen hariannya di `arrival` (status, sumber, jam masuk, jam pulang).<br>**Asal absen harian:** tap kartu di gerbang, atau centang wali kelas untuk siswa yang lupa kartu. Keduanya membuktikan siswa ada di sekolah: gerbang lewat kartu, wali kelas karena melihat siswanya.<br>**Sakit, Izin, Alpa** pada absen harian menolak absen pelajaran hari itu.<br>**Selalu berlaku** saat absen mandiri dinyalakan; tidak ada saklar terpisah. Tidak butuh migrasi. | **Tidak mencegah semuanya.** Siswa yang tap masuk lalu keluar lewat pintu lain tanpa tap pulang masih bisa absen dari luar kelas, dan kartu bisa dipinjamkan bersama akun.<br>**Hari yang bukan hari sekolah** (pengaturan per sekolah, ADR 0012): pelajaran hari itu hanya bisa diabsen mandiri setelah wali kelas mencatat siswa hadir. |
| Guru tetap memegang | **Tanpa tombol "Tandai sisanya hadir"** (dihapus 2026-12-08, keputusan pemilik proyek): wali kelas mencentang absen harian satu per satu bila perlu (kartu hilang atau rusak, sakit, izin, alpa), dan guru mata pelajaran mencentang absen pelajarannya satu per satu.<br>`PUT /attendance/roll` tidak berubah: tanda guru menggantikan tanda `SELF`, sama seperti tanda dari kartu. `GET /attendance/roll` kini menyertakan `source` dan `arrivedTime`, dan daftar hadir menampilkan "Absen sendiri 07.05" atau "Kartu di gerbang 06.52" di samping nama. | Siswa tidak diberi tahu saat guru mengubah tandanya, selain lewat halamannya sendiri. |
| Wali kelas | **Endpoint:** `PUT /v1/classes/:id/homeroom` `{ teacherId }` (`null` untuk mengosongkan, Admin), diaudit `class.homeroom`. Guru dan kelas sekolah lain → 404.<br>**Halaman:** `/m/wali-kelas` (Admin, grup Data Sekolah): tabel kelas tahun ajaran aktif dengan pilihan guru per baris, langsung tersimpan.<br>**Akibat:** guru yang ditunjuk langsung memegang absen harian kelas itu; guru yang dilepas langsung kehilangan aksesnya. | Satu guru boleh menjadi wali lebih dari satu kelas; halaman hanya menampilkannya di samping nama guru. |
| Menu | Admin: "Absensi Siswa" dan "Monitor Gerbang" pindah ke grup "Absensi & Gerbang"; "Wali Kelas" di grup "Data Sekolah". Siswa: "Absen Kelas" di menu utama. Menu guru dan wali tidak berubah. | Menu hanya kemudahan; hak akses tetap diperiksa API. |

## Konsekuensi

**Migrasi `0011_lesson_check_in`:** menambah nilai enum `SELF` dan kolom `student_check_in`. Hanya menambah; tidak mengunci tabel lama lebih lama dari `ALTER TABLE ... ADD COLUMN` dengan nilai bawaan konstan.

**Rollback:** matikan saklar di setiap sekolah. Kolom bisa dihapus; nilai enum di PostgreSQL tidak bisa dihapus begitu saja, jadi tanda `SELF` yang sudah ada harus diubah ke `MANUAL` dan enum dibuat ulang bila benar-benar perlu.

**Risiko titip absen (#19 di keputusan terbuka).** Syarat hadir di sekolah (diminta pemilik proyek, 2026-12-08) menutup absen dari rumah oleh teman yang memegang akun siswa yang tidak masuk. Server tetap tidak tahu apakah siswa ada di ruangan kelas. Pencegahan tambahan yang bisa dibuat nanti, bila sekolah membutuhkannya:

1. kode kelas singkat yang ditampilkan guru di kelas dan berganti tiap beberapa menit;
2. pembatasan jaringan (hanya dari Wi-Fi sekolah), yang rapuh dan bergantung pada infrastruktur sekolah.

Guru pengajar tetap memeriksa dan bisa menimpa tanda siswa.

**Tes:** `backend/test/check-in.spec.ts` (dua sekolah) mencakup saklar mati, belum tap gerbang, absen harian Sakit, centang wali kelas sebagai pengganti kartu, sudah tap pulang, siswa sekolah lain, pelajaran kelas lain, hari lain, belum dibuka, sudah selesai, terlambat, absen ganda, tanda guru yang menang, peran lain yang ditolak, dan penunjukan serta pelepasan wali kelas. Waktu pelajaran di tes dihitung dari jam saat tes berjalan, tetapi beberapa menit menjelang dan sesudah tengah malam (zona sekolah) beberapa pemeriksaan bisa gagal atau dilewati.

## Alternatif yang ditolak

- **Selalu aktif.** Ditolak, karena ada sekolah yang melarang HP; bawaan mati, sekolah memilih.
- **Tabel absensi pelajaran terpisah.** Ditolak; tanda per pelajaran sudah ada di `attendance_marks` dengan `subject_id`, sehingga rekap, cetak, dan rapor langsung ikut.
- **Jendela absen sepanjang hari.** Ditolak; absen untuk pelajaran yang belum atau sudah lewat tidak berarti apa-apa dan mempermudah titip absen.
- **Menunjuk wali kelas hanya lewat form ubah kelas.** Tetap ada, tetapi satu halaman tabel lebih cepat saat awal tahun ajaran.
