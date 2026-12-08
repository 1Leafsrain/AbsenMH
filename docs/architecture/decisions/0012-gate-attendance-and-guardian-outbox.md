# ADR 0012: Absensi gerbang masuk dan pulang, layar gerbang, monitor admin, dan antrean pesan wali

- Status: Proposed (diterapkan di kode, menunggu persetujuan tim, 2026-12-07)
- Melanjutkan [ADR 0011](0011-security-devices-conduct.md) (perangkat dan jalur ketukan) dan [ADR 0009](0009-manual-attendance.md) (absensi manual). Pemilihan perangkat (#8), penyedia WhatsApp (#13), dan biometrik (#15) tetap terbuka.

## Konteks

Klien meminta absensi sekali sehari di gerbang dengan kartu RFID, saat masuk dan pulang:

- layar di gerbang menampilkan nama, kelas, jurusan, tanggal, dan jam;
- admin memantau secara langsung;
- wali menerima pesan WhatsApp.

Perangkat keras dan penyedia WhatsApp belum dipilih.

Pemilik proyek memutuskan pada 2026-12-07:

- **Simulasi dulu.** Kartu dan pengiriman WhatsApp masih placeholder. Yang diuji: absensi tercatat dan tampilannya benar.
- **Server.** Berjalan lokal dulu, tetapi harus mudah dipindah ke hosting klien.
- **Biometrik.** Face ID dan biometrik tidak dipakai untuk sekarang; absensi gerbang sepenuhnya RFID.
- **Titip absen.** Diabaikan dulu, tetapi dicatat sebagai risiko.
- **Arah tap.** Masuk atau pulang ditentukan oleh jam.
- **Pesan ke wali.** Dikirim saat tiba, terlambat, dan pulang; tidak untuk siswa yang belum tap.

Jalur ketukan di ADR 0011 belum cukup untuk itu:

- tap pulang tidak mencatat apa pun;
- tanpa aturan jam, tap kedua di pagi hari terbaca pulang;
- belum ada tampilan untuk orang yang menempelkan kartu;
- status "online" perangkat hanya berubah saat ada tap;
- belum ada worker atau antrean pesan.

## Keputusan

| Area | Yang diterapkan | Batas yang disengaja |
|---|---|---|
| Arah tap | **Kolom baru:** `school_settings.departure_start` (absen pulang dibuka mulai) dan `dismissal_time` (jam pulang).<br>**Bila `departure_start` diisi:** jam sekolah ≥ jam itu berarti pulang, sebelumnya masuk. Tap kedua di pagi hari menjadi `ALREADY_MARKED`.<br>**Bila kosong:** perilaku lama (tap pertama masuk, berikutnya pulang).<br>**Dari perangkat:** `direction` yang dikirim pembaca tetap menang. | Satu pembaca melayani masuk dan pulang; tidak ada tombol arah di gerbang. |
| Pulang siswa | **Kolom baru:** `attendance_marks.departed_at` dan `departure_device_id` (kunci asing komposit), diisi sekali.<br>**Efek:** `LEFT`, atau `LEFT_EARLY` sebelum jam pulang; tap pulang berikutnya `ALREADY_LEFT`.<br>**Tanpa absen masuk** (tidak ada catatan, catatan Sakit/Izin/Alpa, atau tap pulang sebelum jam datang): `LEFT_NO_ARRIVAL`. Tidak membuat absensi; hanya tercatat di log dan ditandai di monitor.<br>**Koreksi manual:** ke Hadir/Terlambat mempertahankan jam pulang; ke Sakit/Izin/Alpa menghapusnya.<br>**Guru:** absensi guru memakai aturan arah yang sama. | Siswa yang tidak tap belum otomatis Alpa. Hari masuk mengikuti baris "Hari sekolah"; libur nasional dan libur semester belum dihitung. |
| Hari sekolah | **Kolom baru:** `school_settings.school_days` (migrasi `0012_school_days`), daftar hari 1 = Senin sampai 7 = Minggu, bawaan Senin–Jumat (sama dengan aturan lama). CHECK: 1–7 hari, nilai 1–7.<br>**Endpoint:** `GET /v1/settings/school-days` (semua peran, tidak sensitif) dan `PUT` (Admin, diaudit `settings.school_days`). Diminta pemilik proyek 2026-12-08 untuk sekolah yang masuk hari Sabtu.<br>**Efek:** ketukan masuk siswa pada hari lain menjadi `NOT_SCHOOL_DAY` (dulu `WEEKEND`; baris log lama tetap ditampilkan). Monitor Gerbang memberi tahu bila hari ini bukan hari sekolah.<br>**Halaman:** panel "Hari sekolah" di Kartu & Perangkat Absensi. | **Sementara di Admin.** Nanti dipindah ke peran kurikulum atau kesiswaan.<br>**Absen guru** lewat kartu tetap tercatat di hari apa pun.<br>**Absen manual** wali kelas tetap boleh di hari apa pun (hari pengganti).<br>Libur nasional dan libur semester belum dihitung (Fase 2). |
| Layar gerbang `/gerbang` | **Halaman:** halaman web tanpa login.<br>**Token:** disimpan di cookie HttpOnly, SameSite=Strict, path `/gerbang`, Secure di produksi. Route handler `/gerbang/api/*` membacanya dan meneruskan ke `POST /v1/devices/events` dan `POST /v1/devices/heartbeat` dengan header `X-Device-Token`. Route handler hanya menerima permintaan dari halaman itu sendiri (`Sec-Fetch-Site` atau `Origin`).<br>**Input kartu:** pembaca kartu USB mode keyboard mengetik ke kolom nomor kartu; untuk simulasi nomor diketik.<br>**Respons tap:** kini berisi `display` (nama, kelas, jurusan, tanggal, jam, jam datang dan pulang) hanya untuk tap yang diterima atau ganda, tanpa NIS dan nomor HP. Ada bunyi beep.<br>**Offline:** tap saat server tidak tersambung disimpan di memori halaman dan dikirim satu per satu, yang lama dulu. Tap baru menunggu antrean habis supaya urutan terjaga. | **Antrean tidak bertahan bila halaman dimuat ulang atau ditutup.** Aturan frontend melarang token dan data siswa di `localStorage`; halaman memperingatkan sebelum ditutup. Antrean persisten butuh keputusan (Fase 2).<br>**Tidak ada tombol putus di layar,** supaya siswa tidak bisa memutus gerbang. Layar kembali ke pengaturan hanya bila server menolak tokennya, misalnya perangkat dinonaktifkan admin. |
| Heartbeat | **Endpoint:** `POST /v1/devices/heartbeat` dengan token perangkat, 30 per menit per token.<br>**Isinya:** memperbarui `last_seen_at`, mengembalikan nama perangkat, nama sekolah, zona waktu, dan jam server.<br>**Pemakaian:** layar gerbang memanggilnya tiap 30 detik, dan jam di layar memakai jam server dengan zona sekolah.<br>**Origin:** pengecualian Origin di API diperluas dari rute tap ke rute ini. | Belum ada peringatan otomatis saat gerbang mati. |
| Monitor | **Endpoint:** `GET /v1/gate/live` (Admin).<br>**Isinya:** angka hari ini dari absensi harian (siswa aktif, hadir, terlambat, sakit, izin, alpa, belum tercatat, sudah pulang, pulang awal), 50 tap terakhir hari ini, dan status perangkat (tersambung bila ada kabar kurang dari 2 menit).<br>**Halaman:** `/m/monitor-gerbang` dengan polling 3 detik yang berhenti saat tab tersembunyi. Widget "Kehadiran Hari Ini" di dashboard admin memperbarui tiap 30 detik.<br>**Alasan polling, bukan SSE:** proxy Next 16 memutus koneksi yang diam 30 detik dan mengompres respons; `EnvelopeInterceptor` membungkus tiap event; penontonnya hanya segelintir admin. | Hanya hari ini, tanpa riwayat. Peran piket, BK, dan kepala sekolah belum ada, jadi hanya admin yang memantau. |
| Antrean pesan wali (outbox) | **Tabel:** `guardian_messages`, ditulis dalam transaksi yang sama dengan tap.<br>**Kapan:** `ARRIVAL` atau `LATE` saat absensi masuk benar-benar dibuat; `DEPARTURE` saat jam pulang pertama kali diisi.<br>**Satu baris per wali:** unik `(sekolah, siswa, wali, tanggal, jenis)`, jadi tap ulang, tap ganda, dan absensi manual tidak membuat pesan baru.<br>**Nomor:** dinormalisasi ke `62…`; wali tanpa nomor valid menjadi `SKIPPED`.<br>**Hak akses:** RLS seperti migrasi 0009. `school_app` tanpa DELETE, dan UPDATE hanya kolom status. | Tidak ada pesan "belum tiba" (keputusan pemilik proyek). Belum ada template, opt-out, jam kirim, dan retensi. |
| Worker | **Proses:** `backend/src/worker.ts`, proses kedua dari codebase yang sama ([ADR 0001](0001-modular-monolith.md)). Dijalankan dengan `pnpm dev:worker` atau `start:worker`.<br>**Siklus tiap 5 detik:**<ol><li>daftar sekolah aktif diambil dari tabel global;</li><li>per sekolah, `Db.run` mengambil maksimal 50 pesan `PENDING` terlama;</li><li>pesan dikirim lewat `WhatsAppSender`.</li></ol>**Gagal kirim:** dicoba lagi sampai 5 kali, lalu `FAILED`.<br>**Pengirim simulasi:** `SimulatedWhatsAppSender` hanya mencatat ke log (nomor disamarkan, tanpa isi pesan) dan menandai `SENT` dengan `simulated`. Penyedia asli nanti cukup satu kelas baru. | **Hanya satu worker.** Belum ada penguncian baris, jadi dua worker bisa mengirim pesan yang sama dua kali.<br>**Pengiriman at-least-once.** Proses yang mati setelah mengirim tetapi sebelum menyimpan status akan mengirim ulang. Penyedia asli perlu kunci idempoten, misalnya id pesan.<br>**Percobaan ulang tanpa jeda bertingkat.** Lima kali dalam sekitar 25 detik; penyedia asli butuh backoff. |
| Tampilan antrean | **Halaman:** tab "Otomatis dari gerbang" di WhatsApp Wali (Admin), memakai `GET /v1/guardian-messages` dan `/summary`.<br>**Tombol cadangan:** membuka `wa.me/<nomor>` tanpa teks dan menyalin isi pesan ke clipboard, supaya nama siswa tidak masuk ke alamat web. | |
| Notifikasi wali | Di dalam aplikasi: tiba, terlambat, dan pulang hari ini. | Belum ada push ke ponsel. |
| Daftar kartu | **Halaman:** `/m/kartu-absensi` (Admin), terpisah dari Kartu & Perangkat Absensi, karena daftar kartu bisa ribuan.<br>**Tabel:** pemilik, NIS/NIP, kelas aktif, nomor kartu, status, tanggal daftar, dan aksi blokir dan persetujuan.<br>**Server:** `GET /v1/credentials` menerima `q` (nama, NIS/NIP, nomor kartu), `kind`, `status`, `holder`, dan `classId`, dan mengembalikan 25, 50, atau 100 baris per halaman dengan cursor.<br>**Ringkasan:** `GET /v1/credentials/summary` memberi jumlah per jenis dan status, wajah tanpa persetujuan, dan siswa aktif tanpa kartu aktif. | **Pencarian memakai `ILIKE '%…%'` tanpa indeks khusus** dan urutan tanggal daftar tanpa indeks; diperkirakan cukup untuk ribuan kartu per sekolah, tetapi belum diukur.<br>Daftar siswa yang belum punya kartu baru berupa angka di ringkasan. |
| Nomor kartu siswa otomatis | **Kapan dibuat:** saat siswa ditambah (`POST /v1/students`, respons membawa `cardNumber`), saat impor (`POST /v1/students/import`, respons membawa daftar siswa baru dengan nomor kartunya), dan lewat tombol "Buat nomor kartu untuk siswa yang belum punya" (`POST /v1/credentials/issue-missing`) untuk siswa yang sudah ada.<br>**Bentuk:** 10 karakter heksadesimal acak (5 byte), lolos aturan bentuk nomor kartu dari migrasi 0009. Acak, bukan berurutan, supaya nomor tidak menunjukkan nomor teman. Nomor tetap pengenal, bukan rahasia.<br>**Unik:** per sekolah lewat indeks unik yang sudah ada; nomor yang bentrok diundi ulang. Kunci advisory per sekolah mencegah dua admin memberi satu siswa dua kartu.<br>**Kartu hilang:** `POST /v1/credentials/:id/replace` memblokir kartu lama dan membuat nomor baru. Kartu lama tetap tersimpan supaya ketukan lama tetap tercatat atas nama siswanya.<br>**Excel:** template impor (lembar Siswa, Petunjuk, Daftar Kelas tahun ajaran aktif; kolom kelas berupa dropdown dari Daftar Kelas, lihat [ADR 0014](0014-teacher-data.md)) dan daftar kartu (`GET /v1/credentials/export`, paling banyak 10.000 baris, diaudit) dibuat dan dibaca di browser oleh `frontend/lib/xlsx.ts` tanpa pustaka tambahan. CSV dengan kolom yang sama tetap diterima.<br>**Pembersihan:** kartu RFID buatan tangan di database lokal pengembang dihapus satu kali atas permintaan pemilik proyek (bukan lewat migrasi). | **Kartu fisik belum ditentukan (#8).** Nomor buatan aplikasi hanya berguna bila kartunya bisa ditulisi nomor itu (misalnya kartu 125 kHz yang dapat ditulis, atau dicetak dan ditulis vendor) dan pembacanya mengirim nomor itu. Kartu yang hanya punya UID pabrik tetap didaftarkan manual.<br>Guru tetap didaftarkan manual.<br>Siswa yang lulus atau pindah belum otomatis diblokir kartunya.<br>Pembaca Excel hanya membaca lembar pertama dan format .xlsx (bukan .xls lama). Sudah dicoba dengan Microsoft Excel (ADR 0014). |

## Konsekuensi

**Migrasi `0010_gate_departure_messages`:**

- kolom yang disebut di atas;
- tabel `guardian_messages` dengan RLS;
- CHECK untuk:
  - format jam;
  - pulang hanya di absensi harian;
  - pulang tidak sebelum datang;
  - format nomor;
  - nomor wajib kecuali `SKIPPED`;
  - `attempts` ≥ 0.

**Rollout dan rollback migrasi:**

- Kolom baru nullable dan tabel baru; data lama tidak diubah.
- CHECK dan kunci asing baru memindai `attendance_marks` sambil mengunci tabel. Aman selama belum ada data produksi. Pada tabel besar, tambahkan dengan `NOT VALID` lalu `VALIDATE CONSTRAINT`.
- Rollback: hapus tabel `guardian_messages` dan kolom-kolom baru. Absensi masuk tidak terpengaruh; jam pulang dan pesan yang sudah tercatat hilang.

**Proses tambahan:** produksi butuh proses ketiga, yaitu worker satu instance di samping API dan web. Worker membuka satu transaksi per sekolah aktif tiap 5 detik, juga saat antrean kosong.

**Beban per tap:**

- tap masuk atau pulang siswa menambah beberapa kueri (wali, nama sekolah, simpan pesan, data tampilan gerbang);
- monitor menambah satu permintaan per 3 detik per admin yang membukanya.

Belum diukur dengan load test. Hasil load test 2026-12-07 tidak mencakup perubahan ini.

**Pindah dari lokal ke server atau LAN sekolah:**

1. `WEB_ORIGIN` di backend berisi alamat web yang dipakai (boleh beberapa, dipisah koma).
2. `next dev` dan `next start` hanya mendengar `127.0.0.1` (`--hostname` di `frontend/package.json`). Komputer gerbang di LAN butuh perubahan itu atau reverse proxy. API tetap di `127.0.0.1` (`HOST`), karena yang memanggilnya adalah server web.
3. Produksi wajib HTTPS: cookie sesi `sid` dan cookie gerbang memakai Secure di produksi. Di browser, `crypto.randomUUID` hanya ada di HTTPS atau localhost; layar gerbang punya cadangan.
4. `API_URL` untuk server web, dipakai oleh rewrite dan route handler gerbang.
5. Batas permintaan per IP di API melihat semua pengguna sebagai IP server web (Fase 7).

**Batas permintaan rute perangkat:** dihitung per token. Token palsu yang bentuknya benar mendapat kuota sendiri, sehingga rute tap dan heartbeat belum terlindung dari banjir permintaan dari satu IP. Ini sama dengan rute tap di ADR 0011 dan dijadwalkan di Fase 7.

**Risiko titip absen:** nomor kartu bukan rahasia dan kartu bisa dipinjamkan, jadi satu siswa bisa menempelkan kartu temannya. Untuk sekarang diabaikan (keputusan pemilik proyek). Pilihan mitigasi nanti:

- petugas piket di gerbang;
- foto saat tap;
- biometrik, yang butuh keputusan #15.

**Face ID:** tidak dipakai di gerbang. Simulasi referensi Face ID dari ADR 0011 tetap ada.

**Tes:** `backend/test/gate.spec.ts` berisi 14 tes, mencakup:

- aturan arah dan pulang;
- tampilan gerbang tanpa NIS dan nomor HP;
- heartbeat: token salah, sekolah lain, perangkat dinonaktifkan;
- pesan tepat sekali per jenis, `SKIPPED` tanpa nomor, tap ulang tanpa pesan baru;
- worker simulasi dan percobaan ulang;
- `/gate/live` per sekolah dan per peran;
- RLS `guardian_messages`;
- notifikasi wali.

`backend/test/security.spec.ts` menguji daftar kartu: pencarian, filter, halaman dengan cursor, ringkasan, sekolah lain, dan peran selain admin. Ia juga menguji nomor kartu otomatis: saat siswa ditambah dan diimpor, tombol untuk siswa yang belum punya (dua kali tidak membuat ganda), ganti kartu, unduhan, audit, dan ketukan dengan nomor buatan aplikasi.

**Belum diuji otomatis:**

- Tampilan frontend (Playwright belum ada).
- Route handler layar gerbang baru diperiksa manual untuk penolakan: permintaan dari situs lain, token salah bentuk, token yang tidak dikenal API.

## Alternatif yang ditolak

- **SSE atau WebSocket untuk monitor:** lihat alasan polling di atas.
- **Token perangkat di `localStorage`:** melanggar aturan frontend. Cookie HttpOnly dengan route handler mencegah skrip halaman menyalin token.
- **Semua alat terhubung ke satu PC admin:** absensi berhenti bila PC itu mati. Semua gerbang dan admin bicara ke server.
- **Redis atau antrean terpisah untuk pesan:** tabel outbox di PostgreSQL cukup, dan tidak menambah layanan.
- **Pesan dikirim langsung saat tap:** tap jadi lambat, dan pesan hilang bila penyedia sedang gagal.
- **Pustaka Excel (`read-excel-file`, `write-excel-file`, `exceljs`):** versi terbaru `read-excel-file` baru terbit sehari sebelum keputusan ini dan menarik beberapa paket kecil yang kurang dikenal; `exceljs` terakhir dirilis 2024 dengan dependensi berat. Template dan daftar kartu hanya butuh teks dan angka, jadi cukup ditulis sendiri (sekitar 300 baris) dengan `DecompressionStream` bawaan browser.
- **Menghapus kartu lama lewat migrasi:** migrasi berjalan juga di produksi nanti, dan role aplikasi sengaja tidak punya izin DELETE pada kartu. Kartu yang sudah tidak dipakai diblokir, bukan dihapus.

## Sengaja tidak dikerjakan

- **Butuh keputusan atau pihak ketiga:**
  - perangkat keras dan protokolnya (#8);
  - penyedia WhatsApp resmi, template, dan opt-out (#13);
  - biometrik (#15).
- **Direncanakan di Fase 2:**
  - Alpa otomatis (dan pesan "belum tiba" bila nanti diputuskan);
  - kalender libur;
  - antrean offline yang bertahan;
  - siklus kartu dan impor kartu massal;
  - peringatan perangkat mati.
