# ADR 0007: Batas awal modul sekolah

- Status: Proposed (diterapkan di kode, menunggu persetujuan tim, 2026-12-05)
- Sebagian batas di bawah sudah diubah oleh [ADR 0008](0008-school-modules-development.md).

## Konteks

Tim meminta seluruh kelompok fitur selain absensi dibuat: pembelajaran, ujian dan nilai, administrasi, layanan, dan lainnya. Beberapa di antaranya menyentuh hal yang belum diputuskan (pertanyaan klien C-01 sampai C-08, penyimpanan berkas, layanan pihak ketiga). Modul dibuat dengan batas paling sempit yang tetap berguna, tanpa layanan baru.

## Keputusan

| Area | Yang diterapkan | Yang sengaja tidak dibuat |
|---|---|---|
| Berkas (materi, buku, arsip) | Hanya tautan `http`/`https` | Unggah berkas; penyedia penyimpanan belum dipilih |
| WhatsApp ke wali | Tautan `wa.me` yang dibuka dan dikirim sendiri oleh pengguna | Pengiriman otomatis, integrasi API |
| Keuangan | Pencatatan tagihan dan tanda lunas manual | Pembayaran, gateway, saldo, laporan akuntansi |
| E-kantin | Daftar menu dan harga | Pemesanan, stok, pembayaran |
| Ujian | Pilihan ganda online, token ruang, jendela waktu, sekali kumpul, dinilai di server | Offline, pengawasan, penyimpanan jawaban sementara, esai |
| Nilai | Tugas, UTS, UAS; rata-rata tanpa bobot | Bobot, deskripsi capaian, rapor |
| PPDB | Diisi petugas sekolah | Formulir publik |
| Pemilihan | Pemilih dicatat terpisah dari hitungan suara; hitungan tertutup untuk semua sampai selesai; pemilihan terkunci setelah suara pertama | Verifikasi independen. Pemilik database tetap dapat melihat hitungan |
| Konseling | Dibaca penulis dan Admin Sekolah; pembacaan oleh admin dicatat | Peran konselor tersendiri |
| Notifikasi | Disusun saat diminta | Tanda sudah dibaca, push, email |

## Konsekuensi

- Tidak ada data yang dikirim ke pihak ketiga oleh aplikasi. Saat pengguna membuka tautan WhatsApp, nomor wali dan isi pesan diteruskan ke WhatsApp oleh browser pengguna.
- Ujian belum diuji beban dan jawaban hilang bila halaman ditutup sebelum dikumpulkan. Belum layak untuk ujian serentak yang penting.
- Pemeriksaan jadwal bentrok dilakukan di aplikasi; dua penyimpanan yang persis bersamaan masih bisa lolos.
- Akses data konseling bergantung pada peran Admin Sekolah; sekolah mungkin menginginkannya lebih sempit.

## Perlu diputuskan tim

Penyimpanan berkas, penyedia WhatsApp dan pembayaran (bila diinginkan), aturan bobot nilai, siapa yang boleh membaca konseling, dan jawaban C-05 sampai C-08.
