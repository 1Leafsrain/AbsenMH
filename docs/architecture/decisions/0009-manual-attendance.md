# ADR 0009: Absensi dicentang manual oleh guru

- Status: Proposed (diterapkan di kode, menunggu persetujuan tim, 2026-12-06)
- Melanjutkan [ADR 0007](0007-school-modules-scope.md) yang menunda absensi, dan mengubah batas "tanpa kehadiran" pada dashboard.

## Konteks

Daftar fitur klien meminta absensi harian dan per mata pelajaran, data sakit/izin, rekap untuk kenaikan kelas, cetak absen, dan kabar ke wali lewat WhatsApp, dengan catatan bahwa guru mencentang absen secara manual. Daftar yang sama menyebut Face ID dan foto kegiatan untuk siswa, sedangkan SRS menyebut RFID. Pertanyaan C-02, C-03, C-04, dan H-09 belum dijawab.

## Keputusan

| Hal | Yang diterapkan | Batas yang disengaja |
|---|---|---|
| Status | Hadir, terlambat, sakit, izin, alpa. Persentase hadir = (hadir + terlambat) / seluruh catatan | Belum ada jam datang/pulang |
| Siapa mengisi | Harian: wali kelas. Per mapel: guru yang punya mapel itu di jadwal kelas. Admin: keduanya. Wali kelas boleh membaca absen mapel | Tidak ada guru pengganti; bila wali kelas berhalangan, admin yang mengisi |
| Kapan | Tidak boleh tanggal mendatang atau di luar tahun ajaran kelas. Guru: sampai 7 hari ke belakang; admin: bebas dalam tahun ajaran | Angka 7 hari ditentukan tanpa konfirmasi sekolah |
| Satu catatan | Satu per siswa per tanggal untuk harian, satu per mapel per tanggal | Mapel yang diajarkan dua jam terpisah dalam sehari tetap satu catatan |
| Koreksi | Ditimpa, tidak bisa dihapus oleh aplikasi, tercatat di audit log (siapa, kapan, siswa mana) | Nilai sebelum koreksi tidak disimpan |
| Sakit/izin | Dikirim siswa atau wali (7 hari ke belakang sampai 30 hari ke depan), diputuskan wali kelas atau admin; yang dicatat staf langsung berlaku. Persetujuan mengubah catatan "alpa" pada rentang itu menjadi sakit/izin | Tanpa unggah surat dokter. Pembatalan setelah disetujui belum ada |
| Kerahasiaan alasan | Alasan hanya terbaca admin, wali kelas, siswa, dan walinya. Guru mapel hanya melihat jenisnya | Catatan per absen terbaca siswa dan wali |
| WhatsApp | Tombol membuka WhatsApp dengan pesan berisi nama siswa, tanggal, dan status; guru yang mengirim. Hanya admin dan wali kelas | Isi pesan ikut dikirim ke WhatsApp lewat tautan saat tombol ditekan. Tidak ada pengiriman otomatis |
| Rekap dan cetak | Rekap per siswa (cetak dan Excel .xlsx; sebelumnya CSV, diganti di [ADR 0014](0014-teacher-data.md)), lembar bulanan terisi atau kosong, ringkasan di halaman kenaikan kelas | Belum masuk rapor karena rentang semester belum disimpan |

## Konsekuensi

- Absensi mengungkap keberadaan anak dari waktu ke waktu, dan alasan sakit adalah data kesehatan. Retensi dan penghapusan belum diputuskan.
- Volume terbesar sejauh ini: kira-kira satu baris per siswa per hari, ditambah satu per mapel bila diisi. Rekap dan ringkasan dashboard belum diuji beban.
- Bila kelak memakai RFID atau cara lain, sumber catatan perlu ditambahkan dan aturan prioritas terhadap centang manual harus diputuskan.

## Belum diputuskan oleh ADR ini

RFID dan C-02/C-03; Face ID dan foto kegiatan (data biometrik anak, perlu keputusan tim dan sekolah serta kajian UU PDP); absensi guru (H-09); pelanggaran siswa.
