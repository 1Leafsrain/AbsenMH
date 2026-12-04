# ADR 0006: pnpm workspaces, NestJS 12 ESM, dan Jest

- Status: Proposed (diterapkan pada fondasi MVP 1, menunggu persetujuan tim, 2026-12-05)

## Keputusan

- Satu repositori dengan pnpm workspaces (`backend`, `frontend`). Versi dependensi dipin persis, lockfile di-commit.
- Backend NestJS 12 berformat ESM. Tes memakai Jest dengan `@swc/jest` dan `--experimental-vm-modules`.
- TypeScript 5.9.3.

## Konsekuensi

- Jest tetap menjadi baseline, tetapi bergantung pada fitur Node yang masih eksperimental.
- `backend/test/preload.js` memuat paket Nest lebih dulu untuk menghindari galat siklus ESM dari paket CommonJS.
- Skrip install dependensi harus diizinkan eksplisit di `pnpm-workspace.yaml` (`allowBuilds`).

## Alternatif

Vitest (default scaffold Nest ESM): tidak dipakai karena baseline proyek Jest. TypeScript 7: belum dipakai; kompatibilitasnya dengan alat di proyek ini belum diuji.
