# ADR 0001: Modular monolith dengan multi-tenancy

- Status: Accepted (baseline yang ditetapkan pemilik proyek, 2026-12-05)

## Konteks

Dua developer, anggaran minimal, target awal 10.000 siswa di banyak sekolah.

## Keputusan

Satu aplikasi NestJS dengan modul berbatas jelas, multi-tenant. Worker dan Outbox Pattern hanya bila dibutuhkan.

## Konsekuensi

- Deployment dan operasional sederhana.
- Batas modul harus dijaga lewat review.
- Kapasitas belum terbukti; wajib load test sebelum klaim apa pun.

## Alternatif

Microservices, Kubernetes, dan Kafka ditolak sampai ada alasan terukur.
