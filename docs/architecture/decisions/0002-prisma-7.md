# ADR 0002: Prisma ORM 7

- Status: Accepted (dipilih pemilik proyek, 2026-12-05)

## Konteks

Per 2026-12-05 di registry npm, tag `latest` paket `prisma` menunjuk `8.0.0-rc.40` (release candidate). Rilis stabil seri 7 adalah `7.10.1`.

## Keputusan

Memakai Prisma ORM 7. Saat implementasi, pin `prisma`, `@prisma/client`, dan driver adapter PostgreSQL pada versi seri 7 yang sama (acuan saat ini `7.10.1`, cek ulang dulu), lalu commit lockfile.

## Konsekuensi

- Jangan memasang Prisma lewat tag `latest`; untuk paket `prisma` tag itu mengarah ke seri 8.
- Skill `prisma-orm-setup` memakai Prisma 8 sebagai default untuk aplikasi baru. Di proyek ini ikuti jalur "earlier version" (Prisma 7) di skill tersebut.
- Skill `prisma-cli` dan `prisma-client-api` ditulis untuk Prisma 7.
- Upgrade ke Prisma 8 memerlukan ADR baru.

## Alternatif

Prisma 8: ditolak untuk saat ini karena masih release candidate.
