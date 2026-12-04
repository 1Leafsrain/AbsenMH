# ADR 0005: Kontrak API mengikuti SRS

- Status: Proposed (diterapkan pada fondasi MVP 1, menunggu persetujuan tim, 2026-12-05)

## Konteks

SRS menetapkan base URL berakhiran `/v1` dan amplop respons sendiri. Draf konvensi proyek sebelumnya mengusulkan `/api/v1` dan RFC 9457.

## Keputusan

- API melayani `/v1/*`. Aplikasi web meneruskan `/api/v1/*` ke API sehingga cookie tetap same-origin.
- Sukses: `{ success, data, meta? }`. Gagal: `{ success: false, error: { code, message, details, requestId } }`.
- Validasi request dengan Zod (`strictObject`) lewat pipe Standard Schema NestJS.

## Konsekuensi

- Sesuai dokumen yang dipegang klien.
- Format error bukan standar RFC 9457.
- Tipe di frontend masih ditulis tangan dan bisa menyimpang dari API.

## Alternatif

RFC 9457 Problem Details: ditolak agar tidak menyimpang dari SRS.
