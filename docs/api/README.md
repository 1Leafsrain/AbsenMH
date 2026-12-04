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
- Request yang mengubah data wajib mengirim header `Origin` yang terdaftar di `WEB_ORIGIN`.
- Sekolah aktif diambil dari sesi. `schoolId` dari request tidak diterima.
- Data sekolah lain dijawab 404. Field tak dikenal ditolak.
- Percobaan login dibatasi per IP dan email (default 10 per menit, disimpan di memori proses).

## Endpoint

SA = Super Admin, A = Admin Sekolah, G = Guru, S = Siswa, W = Orang tua/wali.

| Method dan path | Akses |
|---|---|
| `GET /health` | publik |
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
| `GET, POST /teachers` | A |
