# frontend

Aplikasi web Next.js (App Router), Tailwind CSS, shadcn/ui. Cara menjalankan ada di [README root](../README.md).

- `app/login/` halaman masuk; `app/(app)/` halaman setelah masuk.
- `lib/api.ts` memanggil `/api/v1/*` yang diteruskan ke API (`next.config.ts`).
- `lib/types.ts` ditulis tangan mengikuti respons API.
- `lib/menu.ts` menu sidebar per peran. Item tanpa `href` tampil sebagai "Segera".
- `components/dashboard-ui.tsx` banner, kartu, dan grafik. Jangan menampilkan angka karangan untuk fitur yang belum ada.
- Logo dan foto gedung per sekolah: taruh di `public/schools/<kode>/`, lalu daftarkan di `lib/branding.ts`. Tanpa itu dipakai gambar pengganti.
- Pembatasan menu dan halaman di web hanya untuk kenyamanan; hak akses ditegakkan API.
- `AGENTS.md` dibuat otomatis oleh `next dev`. Isinya tidak mengalahkan [CLAUDE.md](../CLAUDE.md).
