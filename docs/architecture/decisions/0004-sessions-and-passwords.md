# ADR 0004: Sesi cookie di database dan kata sandi scrypt

- Status: Proposed (diterapkan pada fondasi MVP 1, menunggu persetujuan tim, 2026-12-05)

## Konteks

Perlu login untuk lima peran, akses yang bisa dicabut segera, dan sedikit komponen tambahan. Paket `@nestjs/authentication` masih seri 0.x saat dicek.

## Keputusan

- Token sesi acak dan opak di cookie HttpOnly SameSite=Lax; database hanya menyimpan hash SHA-256.
- Status pengguna, sekolah, dan peran dibaca ulang di setiap request.
- Kata sandi di-hash dengan scrypt bawaan Node.js.
- CSRF ditahan dengan SameSite dan pemeriksaan header `Origin`.
- Setiap route wajib menyatakan aksesnya; tanpa deklarasi berarti ditolak.

## Konsekuensi

- Kode autentikasi dipelihara sendiri dan perlu review keamanan sebelum produksi.
- Ada query database di setiap request.
- Pembatasan login disimpan di memori: tidak berbagi antar instance dan hilang saat restart.

## Belum diputuskan

MFA, reset kata sandi, akun wali atau guru di beberapa sekolah.

## Alternatif

JWT stateless (sulit dicabut) dan penyedia identitas pihak ketiga (biaya dan data keluar; perlu persetujuan).
