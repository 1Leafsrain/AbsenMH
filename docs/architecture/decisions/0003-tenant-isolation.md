# ADR 0003: Satu skema dengan `school_id` dan Row Level Security

- Status: Proposed (diterapkan pada fondasi MVP 1, menunggu persetujuan tim, 2026-12-05)

## Konteks

Isolasi data antar sekolah wajib. Tim dua developer dengan anggaran minimal.

## Keputusan

Satu database dan satu skema. Setiap data milik sekolah memiliki `school_id`, foreign key menyertakan tenant, dan RLS dipaksa (`FORCE`). Aplikasi memakai role database tanpa `BYPASSRLS` dan menyetel konteks tenant per transaksi.

## Konsekuensi

- Satu set migrasi untuk semua sekolah, biaya rendah.
- Dua lapis pertahanan: pemeriksaan di API dan RLS.
- Setiap akses data tenant harus lewat `Db.run` dengan scope; tanpa konteks, hasilnya kosong atau ditolak.
- Penyedia PostgreSQL managed harus mendukung role non-`BYPASSRLS`, dan pooler harus aman untuk `set_config` transaction-local.
- Pemulihan data satu sekolah saja lebih sulit dibanding database terpisah.

## Alternatif

Skema atau database per sekolah: ditolak karena migrasi dan operasional berlipat.
