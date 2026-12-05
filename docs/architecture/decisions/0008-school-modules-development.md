# ADR 0008: Pengembangan modul sekolah tanpa layanan pihak ketiga

- Status: Proposed (diterapkan di kode, menunggu persetujuan tim, 2026-12-06)
- Mengubah sebagian batas di [ADR 0007](0007-school-modules-scope.md): berkas, ujian, nilai, tugas, perpustakaan, PPDB, keuangan, e-kantin, notifikasi, pengumuman dan agenda.

## Konteks

Tim meminta versi dasar modul sekolah dikembangkan: ubah/hapus kelas, jurusan, foto dan impor siswa; ujian yang tahan koneksi putus, pengawasan, esai, bobot nilai, rapor; unggah berkas, pengumpulan tugas, peminjaman buku; formulir PPDB publik; pembayaran dan pemesanan kantin; notifikasi; gambar, lampiran, pengulangan, dan pengingat agenda. Penyedia penyimpanan, pembayaran, dan pesan belum dipilih, dan anggaran minim.

## Keputusan

| Area | Yang diterapkan | Batas yang disengaja |
|---|---|---|
| Berkas | Disimpan di PostgreSQL (tabel `files`, ber-RLS). 5 MB per berkas, 500 MB per sekolah, 50 MB per akun selain admin. Jenis mengikuti ekstensi dan harus cocok dengan isi. Hak baca mengikuti data yang menunjuk berkas | Pindah ke object storage setelah penyedia dipilih. Belum ada pemindaian virus. Metadata foto (misalnya lokasi) tidak dihapus |
| Ujian | Jawaban disimpan di perangkat dan dikirim berkala sebagai draf; dikirim ulang saat koneksi kembali; tenggang 5 menit setelah jam selesai; pengawas dapat mengumpulkan draf yang tertinggal | Bukan mode offline penuh: membuka soal tetap butuh koneksi, tidak ada PWA/service worker |
| Pengawasan | Status tiap siswa, jumlah terjawab, dan berapa kali halaman ditinggalkan | Hanya petunjuk dan bisa diakali. Tidak ada kamera, rekaman layar, atau penguncian perangkat |
| Esai dan nilai | Esai dinilai guru. Bobot tugas/UTS/UAS dan batas tuntas diatur per sekolah; komponen yang belum dinilai tidak dihitung | Hasil ujian tidak otomatis masuk ke nilai |
| Rapor | Disusun saat diminta dari nilai, catatan wali kelas, prestasi, ekstrakurikuler; dicetak dari browser | Tidak dibekukan: perubahan nilai atau bobot mengubah rapor lama. Tanpa kehadiran dan tanda tangan elektronik. Format resmi belum dikonfirmasi |
| PPDB publik | Satu-satunya jalur tanpa login: `/daftar/<kode sekolah>`, mati secara bawaan. Sekolah ditentukan dari kode di alamat (pengecualian dari aturan "sekolah dari sesi"). Wajib persetujuan; tidak ada data yang bisa dibaca kembali; 5 kiriman per menit per IP dan 200 per hari per sekolah | Tanpa CAPTCHA, verifikasi telepon/email, atau unggah dokumen. Retensi data pendaftar belum diputuskan |
| Pembayaran | Manual: keluarga membayar di luar aplikasi, mengunggah bukti, admin memeriksa; kuitansi dicetak | Tanpa gateway, cicilan, saldo, atau akuntansi. Bukti gambar bisa dipalsukan sehingga harus dicocokkan dengan mutasi |
| E-kantin | Pesan oleh siswa dan guru, status disiapkan/selesai, bayar tunai | Tanpa stok dan pembayaran di aplikasi |
| Perpustakaan | Jumlah eksemplar, pengajuan, persetujuan, pengembalian, penanda terlambat | Tanpa denda dan barcode |
| Notifikasi | Disusun saat diminta; tanda sudah dibaca disimpan; pengingat agenda H-0 sampai H-30 | Hanya di dalam aplikasi. Tanpa WhatsApp otomatis, push, atau email |
| Agenda berulang | Ditulis sebagai kejadian terpisah (mingguan/bulanan, maks. 52); dapat dihapus serangkaian | Mengubah berlaku untuk satu kejadian |
| Impor siswa | CSV maks. 500 baris, semua tersimpan atau tidak sama sekali | Tanpa impor wali dan akun |

## Konsekuensi

- Berkas memperbesar database serta ukuran dan lama backup/restore. Kuota membatasi tetapi tidak menghilangkan biaya itu; hitung ulang sebelum memilih penyedia database.
- Penyimpanan draf ujian menambah satu tulisan per siswa kira-kira tiap 15 detik selama ujian. Belum diuji beban; jangan dipakai untuk ujian serentak yang penting sebelum diuji (skill `performance-load-testing`).
- Foto siswa, jawaban, bukti bayar, dan data pendaftar adalah data pribadi, sebagian besar milik anak. Kebijakan retensi dan penghapusan dibutuhkan sebelum produksi.
- Formulir publik adalah permukaan serangan baru. Batas kirim disimpan di memori proses.

## Perlu diputuskan tim

Penyedia penyimpanan; penyedia WhatsApp, email, push, dan pembayaran (semuanya butuh akun, biaya, dan pengiriman data ke pihak ketiga); format rapor resmi; retensi data; perlindungan tambahan formulir publik.
