# ADR 0016: Jenis ujian (Harian, UTS, UAS) dan kolom nilai Harian

- Status: Proposed (diterapkan di kode, menunggu persetujuan tim, 2026-12-10)
- Melengkapi [ADR 0015](0015-question-papers.md) (bank soal) dan bobot nilai dari ADR 0008.
- Penomoran: jenis ujian memakai migrasi `0014` (ujian dan nilai) dan `0015` (paket soal). Rencana penugasan guru bergeser menjadi migrasi `0016` dan ADR 0017, pembina ekskul menjadi migrasi `0017` dan ADR 0018.

## Konteks

Pemilik proyek meminta pilihan jenis ujian, yaitu Ujian Harian, UTS dan UAS, supaya bagian administrasi lebih mudah merekap nilai untuk rapor.

Sebelumnya:

- ujian tidak punya jenis;
- buku nilai hanya punya tiga kolom per mapel dan semester: Tugas, UTS dan UAS;
- saat memasukkan hasil ujian ke buku nilai, guru memilih kolom dan semester sendiri, sehingga rekap bergantung pada pilihan yang benar setiap kali.

Pemilik memilih **kolom Harian terpisah** dengan bobotnya sendiri, sehingga rapor punya empat komponen: Tugas, Harian, UTS dan UAS.

Setelah mencoba, pemilik menambahkan dua hal:

- **Paket soal di bank soal juga punya jenis ujian**, dipilih di form paket soal.
- **Semester tidak boleh diisi otomatis.** Tiap sekolah bisa punya awal tahun ajaran sendiri; misalnya sekolah swasta sering mulai lebih lambat daripada sekolah negeri. Jadi semester ujian dipilih manual.

## Keputusan

| Area | Yang diterapkan | Batas yang disengaja |
|---|---|---|
| Data | **Enum baru `ExamKind`** (`DAILY`, `MIDTERM`, `FINAL`).<br>**Kolom baru di `exams`:** `kind` dan `semester` (wajib, semester 1 atau 2).<br>**Nilai baru `DAILY`** di enum `GradeComponent`.<br>**Kolom baru `weight_daily`** di `school_settings`. Aturan bobot kini: keempat bobot terisi dengan jumlah 100, atau keempatnya kosong. | Tugas tetap diisi manual; tidak ada jenis ujian "Tugas". |
| Ujian lama | Migrasi mengisi jenis dari judul: "UTS", "PTS" atau "tengah semester" menjadi UTS; "UAS", "PAS", "PAT", "akhir semester", "akhir tahun" atau "ujian semester" menjadi UAS; sisanya Ujian Harian.<br>Semester diisi dari awal semester 2 tahun ajaran bila sudah diisi admin, selain itu dari bulan (Juli–Desember semester 1, Januari–Juni semester 2).<br>Pengisian dijalankan per sekolah di bawah scope RLS-nya. | Tebakan dari judul bisa keliru. Ujian yang sudah dibuka siswa tidak bisa diubah lewat aplikasi, jadi perbaikan jenis ujian lama dilakukan lewat database bila perlu. |
| Bobot lama | Sekolah yang sudah mengisi bobot mendapat `weight_daily = 0`, sehingga nilai akhir tidak berubah sampai admin mengatur ulang bobot. | Admin perlu membagi ulang bobot agar nilai Harian ikut dihitung. |
| Paket soal | **Kolom baru `kind`** di `question_sets` (wajib, migrasi `0015`). Form paket soal punya pilihan **Jenis ujian** tanpa nilai awal, dan daftar paket menampilkannya. Paket lama diisi dari judul dengan aturan yang sama seperti ujian. | Jenis paket hanya label untuk mencari paket. Ujian tetap punya jenisnya sendiri, karena satu ujian bisa mengambil soal dari beberapa paket. |
| Membuat ujian | `POST` dan `PUT /v1/exams` wajib membawa `kind` dan `semester`. Halaman Ujian memberi pilihan **Jenis ujian** dan **Semester**, **keduanya tanpa nilai awal**, jadi guru selalu memilih sendiri. Pemilih paket soal menampilkan jenis tiap paket.<br>Daftar ujian menampilkan jenis dan semester, dan bisa disaring menurut keduanya. | Semester tidak dicek terhadap tanggal ujian. Pilihan lain untuk nanti ada di bagian Alternatif. |
| Ke buku nilai | `POST /v1/exams/:id/to-grades` tidak lagi menerima kolom dan semester. Kolomnya mengikuti jenis ujian dan semesternya mengikuti semester ujian. Body hanya `{ overwrite }`; jawabannya menyebut `component` dan `semester` yang diisi.<br>**UTS dan UAS:** nilai ujian itu.<br>**Ujian Harian:** rata-rata nilai siswa dari semua Ujian Harian mapel itu, pada semester dan tahun ajaran yang sama, yang sudah selesai. Jadi menekan tombol pada ujian harian mana pun memperbarui kolom Harian dengan rata-rata terbaru. | Rata-rata Harian **tidak menghitung**: ujian yang belum selesai, ujian yang esainya belum dinilai, dan ujian yang tidak diikuti siswa (bukan dihitung nol). Kolom Harian juga tetap bisa diisi manual di halaman Nilai.<br>Aturan menimpa nilai yang berbeda tetap sama (409, lalu kirim ulang dengan menimpa). |
| Rapor dan leger | Kolom Harian tampil di leger, nilai siswa dan rapor; formulir bobot mendapat "Bobot harian (%)". | |

## Konsekuensi

- **Migrasi `0014_exam_kinds`:**
  - Tidak menghapus data.
  - Di DB lokal: "Ulangan Harian Matematika" menjadi Ujian Harian semester 1, "Ujian Semester Ganjil Matematika" menjadi UAS semester 1.
  - `ALTER TYPE ... ADD VALUE` tidak bisa dibatalkan di PostgreSQL. Rollback: kembalikan dari backup sebelum migrasi.
- **Migrasi `0015_question_set_kinds`:** menambah jenis pada paket soal, tanpa menghapus data. Di DB lokal, paket "Kumpulan soal kelas 10" menjadi Ujian Harian. Rollback: kembalikan dari backup sebelum migrasi.
- **Tes:**
  - jenis dan semester ujian yang tidak sah ditolak (400);
  - kolom dan semester ke buku nilai mengikuti ujian, dan pemanggil tidak bisa memilih kolom lain;
  - kolom Harian berisi rata-rata Ujian Harian yang sudah selesai pada semester yang sama, tanpa ujian semester lain dan ujian yang masih berjalan;
  - aturan empat bobot;
  - jenis paket soal wajib dan tersimpan.

## Alternatif yang ditolak

- **Ujian Harian masuk ke kolom Tugas.** Ditolak pemilik proyek, yang memilih kolom Harian terpisah.
- **Satu kolom per ujian harian di buku nilai.** Ditolak untuk sekarang: kunci nilai satu per komponen dan semester, dan rapor hanya butuh rata-ratanya.
- **Guru tetap memilih kolom saat memasukkan nilai.** Ditolak karena itulah sumber rekap yang tidak konsisten.
- **Semester diisi otomatis dari bulan** (Juli–Desember semester 1). Ditolak pemilik proyek karena awal tahun ajaran berbeda antarsekolah.
- **Untuk nanti, belum diputuskan:** semester dihitung dari kalender sekolah sendiri. Tahun ajaran sudah punya "awal semester 2" yang diisi admin untuk rekap kehadiran rapor. Bila tahun ajaran juga diberi tanggal mulai dan selesai, aplikasi bisa mengisi semester dari tanggal ujian menurut kalender sekolah itu, atau minimal memperingatkan bila pilihan guru tidak cocok.
