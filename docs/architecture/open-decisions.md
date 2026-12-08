# Keputusan terbuka

ADR berstatus **Proposed** sudah diterapkan di kode tetapi belum disetujui tim. Mengubahnya setelah ada data produksi akan mahal.

| # | Keputusan | Keadaan |
|---|---|---|
| 1 | Versi Prisma | Disetujui: [ADR 0002](decisions/0002-prisma-7.md) |
| 2 | NestJS 12 ESM dengan Jest | Proposed: [ADR 0006](decisions/0006-workspace-and-tooling.md) |
| 3 | Model isolasi tenant | Proposed: [ADR 0003](decisions/0003-tenant-isolation.md) |
| 4 | Penyedia PostgreSQL managed | Terbuka. Pertimbangkan biaya, region, backup, pooling, role non-`BYPASSRLS` |
| 5 | Autentikasi dan sesi | Proposed: [ADR 0004](decisions/0004-sessions-and-passwords.md). Akun lintas sekolah terbuka. MFA dan reset kata sandi: lihat #17 |
| 6 | Hosting frontend, API, worker | Terbuka. Anggaran dan lokasi data |
| 7 | Package manager dan layout monorepo | Proposed: [ADR 0006](decisions/0006-workspace-and-tooling.md) |
| 8 | Perangkat RFID | Terbuka. Uji sampel dulu (skill `rfid-integration`). Jalur ketukan sudah ada dan diuji dengan simulasi: [ADR 0011](decisions/0011-security-devices-conduct.md). Layar gerbang menerima pembaca USB mode keyboard: [ADR 0012](decisions/0012-gate-attendance-and-guardian-outbox.md). **Nomor kartu siswa kini dibuat aplikasi** (10 karakter heksadesimal), jadi kartu yang dibeli harus bisa ditulisi nomor itu (atau dicetak dan ditulis oleh vendor), dan pembaca harus mengirim nomor tersebut, bukan UID pabrik. Bila kartu yang dipilih hanya punya UID pabrik, siswa didaftarkan manual |
| 9 | Kontrak API | Proposed: [ADR 0005](decisions/0005-api-contract.md) |
| 10 | Pertanyaan klien C-01 sampai C-08 | Terbuka: [kebutuhan](../requirements/README.md) |
| 11 | Batas awal modul sekolah (ujian, keuangan, berkas, WhatsApp, pemilihan, konseling) | Proposed: [ADR 0007](decisions/0007-school-modules-scope.md) |
| 12 | Berkas di database, formulir PPDB publik, ujian dengan draf, pembayaran manual | Proposed: [ADR 0008](decisions/0008-school-modules-development.md) |
| 13 | Penyedia penyimpanan berkas, WhatsApp/email/push, dan pembayaran | Terbuka. Butuh akun, biaya, dan persetujuan pengiriman data ke pihak ketiga. Antrean pesan wali dan worker dengan pengirim simulasi sudah ada ([ADR 0012](decisions/0012-gate-attendance-and-guardian-outbox.md)) |
| 14 | Absensi manual oleh guru, sakit/izin, aturan koreksi dan pesan WhatsApp | Proposed: [ADR 0009](decisions/0009-manual-attendance.md) |
| 15 | Face ID dan foto kegiatan, retensi data absensi | Terbuka. Data biometrik anak. Face ID hanya berupa referensi simulasi tanpa data wajah (ADR 0011). Absensi gerbang tidak memakai Face ID untuk sekarang (keputusan pemilik proyek, 2026-12-07). Sejak 2026-12-08 Face ID disembunyikan dari tampilan (`FACE_ID` di `frontend/lib/features.ts`); API dan datanya tetap ada |
| 16 | Surat dokter di database, pembatalan izin, riwayat koreksi, stok kantin, nilai ujian ke buku nilai, kehadiran di rapor | Proposed: [ADR 0010](decisions/0010-narrow-modules-widened.md). Retensi surat dokter dan format rapor resmi terbuka |
| 17 | MFA TOTP buatan sendiri, reset kata sandi tanpa email, perangkat absensi simulasi, absensi guru, pelanggaran siswa | Proposed: [ADR 0011](decisions/0011-security-devices-conduct.md). Pengiriman email (#13), perangkat (#8), biometrik (#15), dan peran keuangan terbuka. Absensi guru tidak dipakai sejak 2026-12-08 (sistem kedinasan): disembunyikan dari tampilan, lihat #23 |
| 18 | Absensi gerbang masuk dan pulang menurut jam, layar gerbang, monitor admin dengan polling, antrean pesan wali dengan satu worker | Proposed: [ADR 0012](decisions/0012-gate-attendance-and-guardian-outbox.md). Antrean offline yang bertahan di layar gerbang, risiko titip absen, dan penyedia WhatsApp (#13) terbuka |
| 19 | Absen mandiri siswa per pelajaran (bawaan mati, per sekolah), dan endpoint khusus penunjukan wali kelas | Proposed: [ADR 0013](decisions/0013-lesson-check-in.md). Wajib tercatat hadir di sekolah (tap gerbang atau wali kelas) dan belum pulang sudah diterapkan. Pencegahan tambahan (kode kelas dari guru) terbuka |
| 20 | Hari sekolah dipilih tiap sekolah (bawaan Senin–Jumat) | Proposed: [ADR 0012](decisions/0012-gate-attendance-and-guardian-outbox.md). Sementara diatur Admin; libur nasional dan libur semester terbuka |
| 21 | Setup awal sekolah: jenjang (SMP atau SMA saja, tanpa SD; koreksi pemilik proyek 2026-12-08), jurusan menyesuaikan jenjang, logo, foto tampilan, nama sekolah | Terbuka. Dikerjakan paling akhir, sebelum fitur dibagi ke peran (keputusan pemilik proyek, 2026-12-08) |
| 22 | Peran tambahan: kesiswaan, kurikulum (lalu BK, kepala sekolah, piket) | Terbuka. Sementara semua wewenang di Admin; peran dibuat setelah setup awal sekolah (#21) |
| 23 | Data guru: impor dari template Excel dengan akun dan kata sandi awal sekali tampil, ubah NIP dan nama; absensi guru disembunyikan | Proposed: [ADR 0014](decisions/0014-teacher-data.md). Wajib ganti kata sandi saat login pertama, ubah email, nonaktifkan guru, dan penghapusan absensi guru dari backend terbuka |
