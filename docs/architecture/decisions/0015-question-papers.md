# ADR 0015: Bank soal per mata pelajaran dengan paket soal yang dibuat seperti formulir

- Status: Proposed (diterapkan di kode, menunggu persetujuan tim, 2026-12-10)
- Mengubah bank soal dari ADR 0007 dan ADR 0008 (soal lepas, satu per satu, dengan pilihan mata pelajaran dari dropdown).
- Penomoran: bank soal memakai migrasi `0013`. Jenis ujian memakai migrasi `0014` dan `0015` serta [ADR 0016](0016-exam-kinds.md), yang juga menambah jenis ujian pada paket soal. Rencana penugasan guru bergeser menjadi migrasi `0016` dan ADR 0017, pembina ekskul menjadi migrasi `0017` dan ADR 0018.

## Konteks

Pemilik proyek meminta bank soal disusun ulang pada 2026-12-10:

1. **Menu per mata pelajaran.** Bank Soal berisi daftar mata pelajaran yang bisa dibuatkan soal ujian, tanpa memilih dari dropdown.
2. **Mata pelajaran sesuai peran.** Guru hanya melihat mata pelajaran yang ditugaskan kepadanya, sedangkan admin melihat dan bisa mengisi semua mata pelajaran.
3. **Daftar "Soal Ujian".** Di dalam satu mata pelajaran ada daftar soal ujian dan tombol "Tambah Soal Ujian".
4. **Form seperti Google Form.** Tombol itu membuka form tempat guru membuat soal satu per satu.

Pemilik memilih arti "Soal Ujian" sebagai **paket soal**: satu judul dan tingkat kelas yang berisi banyak soal, seperti satu formulir.

## Keputusan

| Area | Yang diterapkan | Batas yang disengaja |
|---|---|---|
| Data | **Tabel baru `question_sets`:** sekolah, mata pelajaran, tingkat kelas, judul, petunjuk, pembuat, dan waktu dibuat dan diubah. Dilindungi RLS seperti tabel sekolah lain, dengan hak `SELECT, INSERT, UPDATE, DELETE`.<br>**Kolom baru di `questions`:** `set_id` dan `position` (wajib).<br>**Kunci asing komposit** `(school_id, set_id, subject_id, grade_level)` ke paket, dengan `ON UPDATE CASCADE`. Akibatnya soal selalu bermapel dan bertingkat sama dengan paketnya, dan mengganti tingkat paket otomatis mengganti tingkat soalnya. | **Mata pelajaran paket tidak bisa diubah**, karena soalnya mungkin sudah dipakai ujian mapel itu.<br>**Pilihan ganda tetap empat pilihan (A–D)**, sesuai tampilan ujian siswa.<br>**Belum ada gambar** di soal maupun pilihan. |
| Soal lama | Migrasi memindahkan setiap soal ke paket "Kumpulan soal kelas N", satu paket per sekolah, mata pelajaran, tingkat kelas dan pembuat, urut waktu dibuat. Pemindahan dijalankan per sekolah di bawah scope RLS-nya, karena role pemilik juga terkena RLS. | Ujian yang sudah ada tetap memakai soal yang sama. Judul paket hasil pindahan bisa diganti guru. |
| Menu mata pelajaran | **`GET /v1/question-sets/subjects`** memberi mapel beserta jumlah paket dan soal milik pengguna.<br>**Admin** mendapat semua mapel sekolah. **Guru** hanya mapel yang ada di jadwal mengajarnya, aturan yang sama dengan `assertTeaches`. | Aturan "ditugaskan" sementara dibaca dari **jadwal pelajaran**, karena tabel penugasan guru belum ada. Saat penugasan guru dibuat (ADR 0017), aturan ini dan `assertTeaches` dipindah ke tabel penugasan. |
| Daftar dan isi paket | **`GET /v1/question-sets?subjectId=`** dan **`GET /v1/question-sets/:id`**.<br>Guru melihat paket buatannya sendiri, hanya untuk mapel yang diajarnya. Admin melihat semua paket beserta nama pembuatnya.<br>Setiap soal membawa jumlah ujian yang memakainya. | Guru yang mengajar mapel sama **tidak saling melihat** paket, sama seperti aturan soal sebelumnya. Berbagi paket antarguru bisa ditambahkan bila diminta. |
| Menyimpan | **`POST /v1/question-sets`** dan **`PUT /v1/question-sets/:id`** menyimpan judul, tingkat, petunjuk dan seluruh soal sekaligus, dalam satu transaksi. Soal dengan id diubah, soal tanpa id ditambahkan, soal yang tidak dikirim dihapus. Urutan kiriman menjadi nomor soal.<br>**Maksimal 100 soal** per paket. Pilihan ganda wajib empat pilihan dan kunci jawaban. Esai tanpa pilihan dan tanpa kunci.<br>**Soal yang sudah dipakai ujian** boleh diperbaiki isinya, tetapi tidak boleh dihapus atau diganti jenisnya (409). Paket yang soalnya dipakai ujian tidak bisa dihapus.<br>**Diaudit** `question_set.create`, `question_set.update` dan `question_set.delete`, tanpa isi soal. | Memperbaiki isi soal yang sudah dipakai ujian tidak mengubah nilai yang sudah dihitung, sama seperti sebelumnya. Tampilan memberi tanda "Dipakai di N ujian". |
| Jalur lama | Resource generik `/v1/questions` dan halaman generiknya dihapus. Soal hanya ditulis lewat paket, supaya aturan paket tidak bisa dilewati. | Pihak lain yang memanggil `/v1/questions` akan mendapat 404. Di kode ini tidak ada pemanggil lain. |
| Tampilan | **`/m/bank-soal`:** kartu per mata pelajaran.<br>**`/m/bank-soal/[mapel]`:** daftar paket dan tombol "Tambah Soal Ujian".<br>**`/m/bank-soal/[mapel]/baru`** dan **`/m/bank-soal/[mapel]/[paket]`:** form bergaya Google Form.<ul><li>Kartu judul berisi tingkat kelas dan petunjuk.</li><li>Satu kartu per soal: jenis soal, pertanyaan, empat pilihan dengan bulatan jawaban benar, serta tombol naik, turun, duplikat, hapus dan "soal di bawah ini".</li><li>Tombol "Tambah soal".</li><li>Bilah simpan yang selalu terlihat.</li><li>Isian yang kurang ditandai per kartu sebelum dikirim.</li><li>Halaman memperingatkan saat ditinggalkan sebelum disimpan.</li></ul>**Halaman Ujian** kini memilih paket soal dulu, lalu soalnya, dengan tombol "Pilih semua soal paket ini". | Peringatan perubahan belum tersimpan hanya muncul saat menutup atau memuat ulang tab, dan saat menekan Batal. Berpindah lewat menu samping tidak dicegah. |

## Konsekuensi

- **Migrasi `0013_question_sets`:**
  - Tidak menghapus data, dan semua soal lama tetap ada.
  - Di DB lokal, 5 soal pindah ke 1 paket, dan 10 tautan soal ke ujian tetap utuh.
  - Rollback: kembalikan dari backup sebelum migrasi. Migrasi ini tidak punya langkah turun otomatis.
- **Tes `backend/test/question-sets.spec.ts`** (dua sekolah):
  - menu mapel per peran;
  - menulis paket dan penolakan isian yang tidak lengkap;
  - mapel yang tidak diajar (403) dan mapel sekolah lain (404);
  - guru lain tidak melihat paket (404);
  - simpan ulang yang mengubah, menyusun ulang, menambah dan menghapus soal, dengan tingkat yang ikut berubah;
  - soal dari paket lain ditolak;
  - perlindungan soal yang dipakai ujian;
  - hapus paket;
  - audit tanpa isi soal;
  - isolasi sekolah di level RLS.

  Tes ujian lama (`modules`, `development`, `narrow`) kini membuat soal lewat paket. Hasilnya 152 tes lulus (154 setelah [ADR 0016](0016-exam-kinds.md)).
- **Diuji di browser lokal dengan data contoh** (paket uji dihapus lagi):
  - menu mapel admin dan guru, serta siswa yang ditolak;
  - form: pesan isian kurang, tambah, duplikat dan hapus kartu, simpan, buka ulang, dan hapus paket;
  - pemilih paket di halaman Ujian.

## Alternatif yang ditolak

- **Soal lepas dengan form untuk banyak soal sekaligus.** Ditolak pemilik proyek, yang memilih paket soal.
- **Paket sebagai label opsional (`set_id` boleh kosong).** Ditolak karena dua jalur menulis soal akan membuat aturan berbeda dan halaman bercabang.
- **Menyimpan per soal setiap kali kartu berubah**, seperti Google Form yang menyimpan otomatis. Ditolak untuk sekarang: banyak permintaan kecil dan keadaan setengah jadi. Menyimpan sekaligus lebih sederhana dan transaksional.
