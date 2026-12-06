# ADR 0010: Batas sempit modul diperlebar tanpa layanan baru

- Status: Proposed (diterapkan di kode, menunggu persetujuan tim, 2026-12-06)
- Mengubah sebagian batas di [ADR 0008](0008-school-modules-development.md) dan [ADR 0009](0009-manual-attendance.md).

## Konteks

Tim meminta versi "sempit" yang tersisa dikembangkan. Sebagian di antaranya sudah dilebarkan oleh ADR 0008, sehingga yang dikerjakan di sini hanya yang masih sempit dan bisa dibuat tanpa akun, biaya, atau pengiriman data ke pihak ketiga.

## Keputusan

| Area | Yang diterapkan | Batas yang disengaja |
|---|---|---|
| Surat sakit/izin | Lampiran opsional (PDF/PNG/JPEG/WEBP, 5 MB) di tabel `files`. Hanya admin, wali kelas, pengunggah, siswa, dan walinya yang dapat membuka; pembacaan oleh orang lain dicatat (`file.read`). Menarik pengajuan yang belum diputuskan ikut menghapus berkasnya | Surat dokter adalah data kesehatan anak dan disimpan di database yang sama dengan lainnya. Belum ada pemindaian virus. Retensi belum diputuskan |
| Pembatalan izin | Wali kelas atau admin dapat membatalkan pengajuan yang sudah disetujui. Catatan "alpa" yang tadinya diubah menjadi sakit/izin kembali menjadi alpa, dan tiap perubahan masuk riwayat. Pengajuan tetap tersimpan berstatus Dibatalkan dan tidak lagi menghalangi pengajuan baru | Hanya catatan yang masih dimiliki pengajuan itu yang dikembalikan; yang sudah dikoreksi tangan oleh guru tidak disentuh. Tidak ada pembatalan oleh keluarga setelah disetujui |
| Riwayat koreksi absensi | Tabel `attendance_revisions` menyimpan status dan catatan sebelum dan sesudah, siapa, dan kapan. Hanya bisa ditambah dan dibaca oleh aplikasi, dan hanya terlihat oleh staf | Koreksi oleh persetujuan izin tidak masuk riwayat (terlacak lewat `leave_request_id`); riwayat tidak punya jangka simpan |
| Stok e-kantin | Stok porsi opsional per menu; kosong berarti tanpa batas. Dikurangi dalam satu pernyataan yang memeriksa dan mengurangi, dikembalikan saat pesanan dibatalkan siswa, guru, atau admin | Tidak ada stok harian otomatis, peringatan stok menipis, atau pembayaran. Batas stok 100.000 dijaga database; bila admin menaikkan stok mendekati batas itu setelah ada pesanan, pembatalan pesanan tersebut gagal dengan galat |
| Ujian ke nilai | Guru pembuat ujian atau admin menyalin nilai akhir (pilihan ganda + esai) ke satu komponen nilai setelah ujian berakhir. Siswa yang esainya belum dinilai dilewati. Nilai berbeda yang sudah ada hanya diganti bila diminta | Hanya satu komponen dan semester per penyalinan, tanpa jadwal otomatis. Tidak ada pemetaan ke bobot selain komponen yang sudah ada |
| Kehadiran di rapor | `academic_years.second_semester_start` (opsional) membagi tahun ajaran menjadi dua semester. Rapor menampilkan absensi harian per semester; tanpa tanggal itu rapor menyatakan belum dapat dihitung | Tanggal semester 2 diisi admin; tidak ada tanggal semester untuk absensi per mapel. Rapor tetap tidak dibekukan dan formatnya belum dikonfirmasi sekolah |

## Konsekuensi

- Tabel baru `attendance_revisions` ber-RLS dan hanya bisa ditambah. Kolom baru: `leave_requests.file_id`, `cancelled_at`, `cancelled_by_user_id`; `attendance_marks.leave_request_id`; `canteen_items.stock`; `canteen_order_items.item_id` (bukan foreign key karena menu boleh dihapus); `academic_years.second_semester_start`.
- Surat dokter menambah ukuran database dan backup. Kuota berkas yang ada (5 MB per berkas, 50 MB per akun) tetap berlaku.
- Belum diuji beban: penyalinan nilai satu per satu (hingga ukuran kelas) dan penghitungan stok bersamaan.

## Sengaja tidak dikerjakan

Butuh keputusan tim, akun, atau pihak ketiga: denda perpustakaan (kebijakan sekolah) dan barcode; CAPTCHA, verifikasi telepon/email, dan unggah dokumen pada PPDB publik (layanan pihak ketiga dan permukaan serangan baru); peran konselor tersendiri (mengubah peran di seluruh aplikasi); membekukan rapor dan format resmi; ujian offline penuh; mengubah satu kejadian agenda berulang untuk seluruh rangkaian; impor wali dan akun.
