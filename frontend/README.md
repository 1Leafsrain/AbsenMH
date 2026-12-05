# frontend

Aplikasi web Next.js (App Router), Tailwind CSS, shadcn/ui. Cara menjalankan ada di [README root](../README.md).

- `app/login/` halaman masuk; `app/(app)/` halaman setelah masuk; `app/daftar/[code]/` formulir PPDB publik (tanpa login).
- `lib/api.ts` memanggil `/api/v1/*` yang diteruskan ke API (`next.config.ts`).
- `lib/types.ts` ditulis tangan mengikuti respons API.
- Unggah berkas: `components/files.tsx` (`FileField` dipakai di dalam `Form`) dan `uploadFile` di `lib/api.ts`.
- Layar ujian siswa (`components/exam-sitting.tsx`) menyimpan cadangan jawaban di `localStorage` dan menghapusnya setelah terkumpul.
- `app/(app)/dashboard/` satu berkas per peran (`admin-home.tsx`, `student-home.tsx`, `teacher-home.tsx`).
- `lib/menu.ts` menu sidebar per peran.
- Absensi: `components/attendance-roll.tsx` (centang guru), `attendance-family.tsx` (siswa dan wali), `attendance-widgets.tsx` (dashboard), `lib/attendance.ts` (label dan ekspor CSV yang menetralkan rumus). Halaman `m/absensi`, `m/izin`, `m/rekap-absen`, `m/cetak-absen`.
- `components/dashboard-ui.tsx` banner, kartu, dan daftar; `components/charts.tsx` grafik SVG tanpa pustaka tambahan.
- `app/(app)/pengumuman/` dan `app/(app)/agenda/`; potongan yang dipakai dashboard ada di `components/bulletin.tsx`.
- `app/(app)/m/` modul sekolah. Daftar sederhana dibuat dari definisi di `lib/resource-defs.tsx` lewat `components/resource-page.tsx` (rute `/m/[slug]`); alur khusus (ujian, nilai, keuangan, dan lainnya) punya halaman sendiri. Halaman baru didaftarkan di `pages` pada `lib/menu.ts` agar muncul di "Semua Menu".
- `lib/demo.ts` data contoh dari mockup, hanya untuk sekolah `SKAS`, berlabel "Data contoh", mati di build produksi (kecuali `NEXT_PUBLIC_DEMO_DATA=1`). Jangan menampilkan angka karangan di luar berkas ini. Hapus tiap blok saat fiturnya sudah dibuat.
- Logo, foto, dan hiasan per sekolah: taruh di `public/schools/<kode>/`, lalu daftarkan di `lib/branding.ts`. Tanpa itu dipakai gambar pengganti. Berkas di `public/schools/skas/` dipotong dari mockup; ganti dengan berkas asli dari sekolah sebelum dipakai di produksi.
- Ukuran font dasar mengikuti lebar jendela (`app/globals.css`) agar proporsinya sama dengan mockup 1600 px.
- Pembatasan menu dan halaman di web hanya untuk kenyamanan; hak akses ditegakkan API.
- `AGENTS.md` dibuat otomatis oleh `next dev`. Isinya tidak mengalahkan [CLAUDE.md](../CLAUDE.md).
