# Fitur menurut "Absensi MH.pdf"

Sumber: PDF desain SMK As-Salafiyah Cirebon (tidak disimpan di repositori). Isinya daftar fitur dan gambar dashboard untuk server utama (admin), siswa, dan guru. Status per 2026-12-07.

| Fitur | Status | Keterangan |
|---|---|---|
| Tampilan dashboard sesuai desain | Tampilan saja | Dashboard admin, siswa, guru mengikuti mockup; angka dan isi yang fiturnya belum ada adalah data contoh (`frontend/lib/demo.ts`) |
| Profil sekolah | Sebagian | Nama, alamat, motto |
| Data kelas | Ada | Lihat, tambah, ubah, hapus (bila belum ada riwayat), jurusan, penempatan siswa |
| Data siswa | Sebagian | Lihat, cari, tambah, ubah nama/status, wali, foto, impor CSV; jurusan mengikuti kelas. Biodata lengkap belum |
| Info dan data PPDB | Sebagian | Formulir publik dan pencatatan petugas; diterima menjadi siswa. Unggah dokumen pendaftar belum |
| Absensi siswa dan per mapel (centang manual guru) | Ada | Harian oleh wali kelas, per mapel oleh pengajar; siswa dan wali melihat miliknya ([ADR 0009](../architecture/decisions/0009-manual-attendance.md)) |
| Absensi gerbang dengan kartu RFID (masuk dan pulang, sekali sehari) | Simulasi | Layar gerbang `/gerbang` menampilkan nama, kelas, jurusan, tanggal, dan jam; arah masuk atau pulang menurut jam; Monitor Gerbang untuk admin; pesan ke wali saat tiba, terlambat, dan pulang masuk antrean dengan pengirim simulasi. Perangkat keras dan penyedia WhatsApp belum dipilih ([ADR 0012](../architecture/decisions/0012-gate-attendance-and-guardian-outbox.md)) |
| Absensi Face ID dan foto kegiatan | Belum | Tidak dipakai untuk sekarang; absensi gerbang memakai RFID (keputusan pemilik proyek, 2026-12-07) |
| Data siswa sakit/izin | Ada | Pengajuan oleh siswa atau wali, diputuskan wali kelas atau admin. Tanpa unggah surat dokter |
| Pelanggaran siswa | Ada | Dicatat guru dan admin, dilihat siswa dan wali ([ADR 0011](../architecture/decisions/0011-security-devices-conduct.md)) |
| Data akademik dan non-akademik | Sebagian | Catatan per siswa |
| Hari libur, agenda, rapat orang tua | Ada | Admin menulis; semua peran membaca sesuai sasaran. Pengulangan, gambar, lampiran, pengingat di aplikasi |
| Pengumuman / informasi sekolah (di gambar) | Sebagian | Teks, gambar, lampiran, notifikasi di aplikasi. Kiriman ke ponsel belum |
| Tata tertib | Ada | |
| Rekap kenaikan kelas, cetak absen, kirim WhatsApp ke wali | Sebagian | Rekap kehadiran (cetak, unduh Excel, di halaman kenaikan kelas); lembar absen terisi atau kosong; WhatsApp berupa tautan yang dikirim guru, ditambah antrean pesan otomatis dari gerbang yang pengirimannya masih simulasi |
| Ujian sekolah: dashboard, bank soal, jadwal, hasil, nilai/leger, kartu ujian, login soal | Sebagian | Bank soal per mata pelajaran berisi paket soal (pilihan ganda dan esai) yang dibuat seperti formulir; ujian bertoken dengan jenis Ujian Harian/UTS/UAS per semester, simpan otomatis, pantauan, nilai masuk ke kolom Tugas/Harian/UTS/UAS, bobot nilai, rapor. Mode offline penuh belum; belum diuji beban |
| Arsip sekolah | Ada | Dokumen berupa tautan atau berkas (maks. 5 MB) |
| Pemilihan ketua digital dan guru favorit | Ada | Rahasia; hasil setelah ditutup |
| E-perpustakaan (e-book siswa, modul guru) | Ada | Tautan atau berkas; peminjaman buku cetak |
| E-kantin | Sebagian | Menu dan pemesanan; bayar tunai. Pembayaran di aplikasi belum |
| Hanya di gambar: kerja sama sekolah, materi dan tugas, prestasi, ekstrakurikuler, konseling, administrasi, notifikasi, pengaturan akun | Sebagian | Tugas bisa dikumpulkan dan dinilai; administrasi berupa tagihan dengan bukti bayar manual; notifikasi hanya di aplikasi; pengaturan akun berupa ganti kata sandi |

## Perlu diklarifikasi

- Face ID atau RFID (pertanyaan C-02 di [README](README.md))? Untuk sekarang RFID (keputusan pemilik proyek, 2026-12-07). Bila Face ID dipertimbangkan lagi: wajah adalah data biometrik, sebagian besar milik anak; UU PDP menggolongkannya sebagai data pribadi spesifik.
- Titip absen: kartu bisa dipinjamkan ke teman. Diabaikan untuk sekarang; pilihan mitigasi ada di [ADR 0012](../architecture/decisions/0012-gate-attendance-and-guardian-outbox.md).
- PPDB ada di daftar fitur tetapi tidak di menu gambar; "Kerja Sama Sekolah" sebaliknya.
- Belum ada desain untuk akun orang tua.
- Berkas asli logo, foto gedung, dan foto lain belum diterima; yang dipakai sekarang potongan dari mockup. Izin pemakaian foto (termasuk foto orang) perlu dipastikan sebelum produksi.
