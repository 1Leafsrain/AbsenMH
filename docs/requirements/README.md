# Kebutuhan

Sumber utama: dokumen "Technical Architecture & SRS - School Platform" (PDF, tidak disimpan di repositori). Salinan yang diterima mulai dari bagian 5; **bagian 1-4 tidak ada** dan perlu diminta. Kebutuhan belum divalidasi dengan sekolah.

Desain tampilan dan daftar fitur dari "Absensi MH.pdf": [absensi-mh.md](absensi-mh.md).

## Diketahui

- Target awal 10.000 siswa, banyak sekolah (multi-tenant).
- Peran: Super Admin, Admin Sekolah, Guru, Siswa, Orang Tua.
- Data siswa, orang tua, nilai, keuangan, dan absensi harus aman dan terisolasi per sekolah.
- Tim dua developer, anggaran minimal. Estimasi SRS: 28-32 minggu untuk versi awal lengkap.

## Rilis menurut SRS

| Rilis | Isi | Target | Status |
|---|---|---|---|
| MVP 1 | Tenant, user, siswa, kelas | Minggu 6 | Fondasi dibuat, lihat di bawah |
| MVP 2 | RFID dan absensi | Minggu 10 | Absensi manual ada ([ADR 0009](../architecture/decisions/0009-manual-attendance.md)); RFID belum |
| MVP 3 | Akademik dan CBT | Minggu 17 | Belum |
| MVP 4 | Keuangan dan portal orang tua | Minggu 20 | Belum |
| MVP 5 | E-learning dan layanan digital | Minggu 24 | Belum |
| Produksi | Hardening, UAT, rollout | Minggu 32 | Belum |

## Sisa pekerjaan di sekitar MVP 1

- Lupa/reset kata sandi, ganti kata sandi awal, MFA.
- Impor siswa massal.
- Pengaturan dan modul per sekolah.
- Menautkan akun yang sudah ada ke sekolah lain (undangan). Saat ini email yang sudah terdaftar ditolak.
- Memilih wali yang sudah ada dari UI.
- Melihat audit log tingkat platform.
- Tes Playwright, CI, tipe frontend yang dihasilkan dari OpenAPI.

## Pertanyaan kritis untuk klien (dari SRS, belum dijawab)

| ID | Pertanyaan | Dampak |
|---|---|---|
| C-01 | Sistem dijual ke banyak sekolah atau hanya jaringan sekolah tertentu? | Multi-tenancy dan billing |
| C-02 | RFID menggantikan face recognition yang disebut di PDF? | Hardware dan alur absensi |
| C-03 | Apakah setiap siswa mendapat satu kartu RFID? | Siklus hidup kartu |
| C-04 | Absensi per mapel memakai RFID atau input guru? | Desain absensi |
| C-05 | CBT harus tetap berjalan saat internet sekolah mati? | Arsitektur CBT |
| C-06 | CBT memerlukan webcam/proctoring? | Keamanan dan biaya |
| C-07 | Payment gateway apa yang dipakai? | Integrasi keuangan |
| C-08 | E-Kantin memakai saldo internal atau pembayaran langsung? | Arsitektur keuangan |

SRS juga memuat pertanyaan H-01 sampai H-10 (akun orang tua, komunikasi orang tua-guru, WhatsApp, buku digital, perpustakaan, kantin, voting, format rapor, absensi guru, tanda tangan elektronik).

## Perlu dijawab juga

1. Berapa sekolah pada rilis awal, dan berapa siswa di sekolah terbesar?
2. Pengguna bersamaan pada jam puncak? Kapan puncaknya?
3. Retensi data, lokasi hosting, dan kewajiban UU PDP (UU 27/2022)?
4. Batas anggaran bulanan?
5. Data lama apa yang harus dimigrasikan?
