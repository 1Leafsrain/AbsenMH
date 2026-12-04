# backend

API NestJS (ESM) dengan Prisma 7 dan PostgreSQL. Worker belum ada. Cara menjalankan ada di [README root](../README.md).

| Skrip | Fungsi |
|---|---|
| `pnpm dev` | Mode pengembangan, membaca `.env` |
| `pnpm build`, `pnpm start` | Build dan jalankan hasilnya |
| `pnpm typecheck` | Pemeriksaan tipe |
| `pnpm test` | Tes integrasi isolasi di database `school_test` |
| `pnpm db:migrate`, `pnpm db:seed` | Migrasi dan data contoh (hanya lokal) |

Variabel lingkungan dibuat oleh `pnpm setup:env` dari root.
