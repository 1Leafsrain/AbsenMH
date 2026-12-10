# API

REST di NestJS. API melayani `/v1/*`; web meneruskan `/api/v1/*` ke sana sehingga browser tetap satu origin ([ADR 0005](../architecture/decisions/0005-api-contract.md)). Rincian bentuk request ada di OpenAPI: `http://127.0.0.1:3001/docs` (non-produksi).

## Bentuk respons

```json
{ "success": true, "data": {}, "meta": { "nextCursor": null } }
```

```json
{ "success": false, "error": { "code": "NOT_FOUND", "message": "...", "details": [], "requestId": "..." } }
```

`meta` hanya ada pada daftar berhalaman.

## Autentikasi dan keamanan

- Cookie sesi `sid` (HttpOnly, SameSite=Lax), berlaku 8 jam.
- Request yang mengubah data wajib mengirim header `Origin` yang terdaftar di `WEB_ORIGIN`, kecuali rute perangkat yang membawa `X-Device-Token`.
- Sekolah aktif diambil dari sesi. `schoolId` dari request tidak diterima.
- Data sekolah lain dijawab 404. Field tak dikenal ditolak.
- Percobaan login dibatasi per IP dan email (default 10 per menit, disimpan di memori proses).
- Pengecualian tanpa sesi:
  - formulir PPDB (`/public/schools/:code/*`): sekolah ditentukan dari kode di alamat, hanya bila pendaftaran dibuka;
  - rute perangkat (`POST /devices/events`, `POST /devices/heartbeat`): sekolah dan perangkat ditentukan dari token perangkat (`dv1.<schoolId>.<rahasia>`, hanya hash-nya yang disimpan). Batas per token: 300 dan 30 per menit.

## Endpoint

SA = Super Admin, A = Admin Sekolah, G = Guru, S = Siswa, W = Orang tua/wali.

| Method dan path | Akses |
|---|---|
| `GET /health` | publik |
| `GET /public/schools/:code/admission`, `POST /public/schools/:code/applicants` | publik (kirim: 5 per menit per IP, 200 per hari per sekolah) |
| `POST /auth/login` | publik |
| `POST /auth/logout`, `POST /auth/refresh` | semua yang masuk |
| `GET /auth/me`, `GET /auth/memberships`, `POST /auth/switch-school` | semua yang masuk |
| `GET, POST /platform/schools`, `PATCH /platform/schools/:id` | SA |
| `GET /school/profile` | A, G, S, W |
| `PATCH /school/profile`, `GET /school/summary`, `GET /school/audit-logs` | A |
| `GET /students`, `GET /students/:id`, `GET /students/:id/guardians` | A, G (kelas perwalian) |
| `POST /students`, `PATCH /students/:id`, `POST /students/:id/guardians` | A |
| `GET /guardians/me/children`, `GET /guardians/me/children/:studentId` | W |
| `GET /me/student` | S |
| `GET /academic-years` | A, G |
| `GET /classes`, `GET /classes/:id` | A, G (kelas perwalian) |
| `POST /academic-years`, `POST /classes`, `POST /classes/:id/students` | A |
| `GET, POST /teachers` (daftar membawa `email` akun dan `homeroomOf`), `PUT /teachers/:id` (`employeeNumber`, `fullName`), `POST /teachers/import` (`rows[]`: `employeeNumber`, `fullName`, `email` opsional; maks. 300; semua atau tidak sama sekali; baris dengan email mendapat akun dan `initialPassword` yang dikembalikan sekali) | A |
| `GET /bulletin` (ringkasan untuk dashboard) | A, G, S, W |
| `GET /announcements`, `GET /agenda-events` | A, G, S, W (selain A: hanya yang ditujukan ke semua atau perannya) |
| `POST /announcements`, `PUT, DELETE /announcements/:id` | A |
| `POST /agenda-events`, `PUT, DELETE /agenda-events/:id` | A |
| `POST /auth/change-password` | semua yang masuk |
| `GET /subjects`, `GET /lessons`, `GET /school-rules`, `GET /achievements`, `GET /books`, `GET /canteen-items`, `GET /extracurriculars` | A, G, S, W (jadwal: G miliknya; S dan W kelasnya) |
| `POST, PUT, DELETE` untuk daftar di atas | A |
| `GET /materials` | A, G (miliknya dan semua modul), S dan W (materi dan tugas kelasnya) |
| `POST, PUT, DELETE /materials` | A, G (miliknya, hanya kelas dan mapel yang diajar) |
| `GET /question-sets/subjects` (menu Bank Soal: mapel beserta jumlah paket dan soal) | A (semua mapel), G (mapel di jadwal mengajarnya) |
| `GET /question-sets?subjectId=`, `GET /question-sets/:id` | A (semua paket), G (paket miliknya, hanya mapel yang diajar) |
| `POST /question-sets`, `PUT, DELETE /question-sets/:id` (paket dan soalnya disimpan sekaligus; paket wajib membawa `kind` `DAILY`/`MIDTERM`/`FINAL`; soal yang dipakai ujian tidak bisa dihapus atau diganti jenisnya) | A, G (miliknya, hanya mapel yang diajar) |
| `GET /student-records` | A, G (kelas perwalian), S dan W (miliknya) |
| `POST, PUT, DELETE /student-records`; `/applicants`; `/archive-documents` | A |
| `GET /partnerships` / ubah | A, G / A |
| `GET /elections` / ubah, kandidat | A, G, S / A |
| `POST /elections/:id/vote` | G, S |
| `GET /extracurriculars/:id/members` | A, G |
| `POST /extracurriculars/:id/members`, `DELETE .../members/:studentId` | A, S (hanya dirinya; `me`) |
| `GET /exams` | A, G (kelas yang diampu), S (kelasnya, tanpa token) |
| `POST, PUT, DELETE /exams`, `GET /exams/:id`, `GET /exams/:id/results` (ujian wajib membawa `kind` `DAILY`/`MIDTERM`/`FINAL` dan `semester` 1 atau 2) | A, G |
| `POST /exams/:id/to-grades` (`{ overwrite }`; kolom dan semester mengikuti ujian, Harian = rata-rata Ujian Harian semester itu yang sudah selesai) | A, G (mapel yang diajar) |
| `GET /exams/:id/monitor`, `POST /exams/:id/collect` | A, G |
| `GET /exams/:id/essays`, `PUT /exams/:id/essay-scores` | A, G |
| `POST /exams/:id/open`, `POST /exams/:id/save`, `POST /exams/:id/submit` | S |
| `GET /grades/leger`, `PUT /grades` | A, G |
| `GET /grades/mine` | S, W |
| `GET /exam-cards` / `PUT /settings/exam-card` | A, S, W / A |
| `GET, POST /counseling-tickets` / `POST /counseling-tickets/:id/reply` | A (baca), S / A |
| `GET /bills` / `POST /bills`, `POST /bills/:id/pay`, `/unpay`, `DELETE /bills/:id` | A, S, W / A |
| `POST /applicants/:id/accept`, `GET /classes/:id/history`, `POST /classes/:id/promote` | A |
| `GET /options` (pilihan untuk formulir) | A, G |
| `GET /notifications`, `POST /notifications/read` | A, G, S, W |
| `POST /files?purpose=&name=`, `GET /files/:id` | tergantung jenis dan data yang menunjuk berkas |
| `PUT /classes/:id`, `DELETE /classes/:id` (ditolak bila sudah ada riwayat) | A |
| `PUT /classes/:id/homeroom` (`{ teacherId }`, `null` untuk mengosongkan; diaudit `class.homeroom`) | A |
| `GET /majors` / ubah | A, G, S, W / A |
| `POST /students/import`, `PUT /students/:id/photo` | A |
| `GET /report-cards/choices`, `GET /report-cards` | A, G (kelas perwalian), S dan W (miliknya) |
| `PUT /report-cards/note` | A, G (wali kelas) |
| `GET /settings/grading` / ubah (bobot tugas, harian, UTS, UAS: keempatnya berjumlah 100 atau semuanya kosong) | A, G, S, W / A |
| `GET, PUT /settings/admission` | A |
| `GET /settings/payment` / ubah | A, S, W / A |
| `GET /submissions` / `PUT /materials/:id/submission` | S, W / S |
| `GET /materials/:id/submissions`, `POST /submissions/:id/grade` | A, G (materinya) |
| `GET /book-loans` | A, S, W |
| `POST /books/:id/borrow`, `POST /book-loans/:id/cancel` | S |
| `POST /books/:id/lend`, `POST /book-loans/:id/approve`, `/reject`, `/return` | A |
| `POST /bills/:id/confirmations` | S, W |
| `POST /payment-confirmations/:id/approve`, `/reject` | A |
| `GET /canteen-orders` | A (semua), G dan S (miliknya) |
| `POST /canteen-orders`, `POST /canteen-orders/:id/cancel` | G, S |
| `POST /canteen-orders/:id/status` | A |
| `GET /attendance/classes` | A, G |
| `GET, PUT /attendance/roll` | A; G (harian: wali kelas; mapel: pengajar mengisi, wali kelas membaca) |
| `GET /attendance/recap` | A, G (sama dengan hak baca di atas) |
| `GET /attendance/check-in` (pelajaran kelasnya hari ini, terbuka atau tidak, dan absen yang sudah tercatat), `POST /attendance/check-in` (`{ lessonId }`; hanya bila sekolah mengizinkan, 10 menit sebelum mulai sampai selesai, dan setelah siswa tercatat hadir di sekolah hari itu dan belum pulang) | S |
| `GET /attendance/summary`, `GET /attendance/students/:id` | A, G (kelas perwalian), S dan W (miliknya) |
| `GET, POST /leave-requests`, `GET /leave-requests/students`, `DELETE /leave-requests/:id` | A, G (kelas perwalian), S dan W (miliknya); tarik hanya oleh pengirim sebelum diputuskan |
| `POST /leave-requests/:id/review` | A, G (wali kelas) |
| `GET, POST /devices`, `POST /devices/:id/revoke`, `POST /devices/:id/token` (token baru, tampil sekali; token lama langsung tidak berlaku), `POST /devices/:id/simulate-tap`, `GET /devices/events` | A |
| `GET, POST /credentials`, `POST /credentials/:id/block`, `/unblock`, `/consent`, `/withdraw-consent` | A |
| `POST /credentials/issue-missing` (nomor kartu untuk semua siswa aktif yang belum punya kartu aktif), `POST /credentials/:id/replace` (kartu siswa hilang: blokir yang lama, buat nomor baru), `GET /credentials/export?q=&kind=&status=&holder=&classId=` (semua yang cocok, maks. 10.000, diaudit). `POST /students` dan `POST /students/import` membuat nomor kartu untuk siswa baru dan mengembalikannya | A |
| `GET /credentials?q=&kind=&status=&holder=&classId=&limit=&cursor=` (cari nama, NIS/NIP, atau nomor kartu; per halaman dengan cursor; siswa membawa kelas aktifnya), `GET /credentials/summary` (jumlah kartu per jenis dan status, wajah tanpa persetujuan, siswa aktif tanpa kartu aktif) | A |
| `POST /devices/events` (ketukan, batch 1-100), `POST /devices/heartbeat` (kabar perangkat, nama sekolah, jam server) | perangkat (`X-Device-Token`, tanpa sesi) |
| `GET /settings/school-days` / `PUT` (`{ schoolDays: [1..7] }`, 1 = Senin; bawaan Senin–Jumat) | A, G, S, W / A |
| `GET, PUT /settings/check-in` (`studentCheckIn`: siswa boleh absen sendiri per pelajaran; bawaan mati) | A |
| `GET, PUT /settings/attendance` (jam masuk, toleransi, absen pulang dibuka mulai, jam pulang) | A |
| `GET /gate/live` (angka hari ini, 50 ketukan terakhir, status perangkat) | A |
| `GET /guardian-messages?date=&status=`, `GET /guardian-messages/summary?date=` | A |

Batasan tiap modul: [ADR 0007](../architecture/decisions/0007-school-modules-scope.md), [ADR 0008](../architecture/decisions/0008-school-modules-development.md), [ADR 0009](../architecture/decisions/0009-manual-attendance.md), [ADR 0011](../architecture/decisions/0011-security-devices-conduct.md), [ADR 0012](../architecture/decisions/0012-gate-attendance-and-guardian-outbox.md), dan [ADR 0013](../architecture/decisions/0013-lesson-check-in.md).

Jawaban `POST /devices/events` berisi `results[]` per ketukan: `result`, `direction`, `effect`, `holder`, `replay`, dan `display` (nama, kelas, jurusan, tanggal dan jam sekolah, jam datang dan pulang hari itu). `display` hanya diisi untuk ketukan yang diterima atau ganda, dan tidak memuat NIS atau nomor HP. Efek ketukan pulang siswa: `LEFT`, `LEFT_EARLY` (sebelum jam pulang), `ALREADY_LEFT`, atau `LEFT_NO_ARRIVAL` (tidak ada absen masuk; tidak dicatat). Ketukan masuk siswa di luar hari sekolah: `NOT_SCHOOL_DAY` (log lama: `WEEKEND`). `GET /gate/live` membawa `schoolDay` dan `settings.schoolDays`.

`PUT /attendance/roll` hanya menulis siswa yang dikirim (`classId`, `date`, `subjectId` opsional, `entries`) dan menggantikan tanda dari kartu atau absen sendiri. `GET /attendance/roll` menyertakan `source` (`MANUAL`, `RFID`, `FACE`, `SELF`) dan `arrivedTime` (JJ:MM) tiap siswa. `POST /attendance/check-in` menjawab `{ recorded, status, source }`; tanda yang sudah ada (milik siswa atau guru) tidak diubah, dan statusnya `LATE` bila lewat toleransi terlambat sekolah dari jam mulai pelajaran. `GET /attendance/recap` tanpa `from`/`to` mencakup tahun ajaran kelas sampai hari ini; rentang sampai 31 hari juga mengembalikan tanda per tanggal.

## Berkas

`POST /files` menerima isi berkas mentah (`Content-Type: application/octet-stream`), maksimal 5 MB, dan mengembalikan `id`. Berkas lalu dipasang pada data lewat field seperti `fileId` atau `imageFileId`; unggahan yang tidak dipasang dihapus setelah sehari. Gambar dikirim `inline`, jenis lain sebagai unduhan.

`PUT` mengganti seluruh isi: field opsional yang tidak dikirim menjadi kosong, termasuk gambar dan lampiran. `POST /agenda-events` menerima `repeat` (`WEEKLY`/`MONTHLY`) dengan `repeatCount`; `DELETE /agenda-events/:id?series=true` menghapus serangkaian. Daftar berhalaman memakai `cursor` dan `limit` (maks. 100). `GET /agenda-events` menerima `period=upcoming|past` dan `category`. Tanggal agenda `YYYY-MM-DD` dan jam `HH:MM` mengikuti zona waktu sekolah.
