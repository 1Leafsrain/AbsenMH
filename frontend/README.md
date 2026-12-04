# frontend

Aplikasi web Next.js (App Router), Tailwind CSS, shadcn/ui. Cara menjalankan ada di [README root](../README.md).

- `app/login/` halaman masuk; `app/(app)/` halaman setelah masuk.
- `lib/api.ts` memanggil `/api/v1/*` yang diteruskan ke API (`next.config.ts`).
- `lib/types.ts` ditulis tangan mengikuti respons API.
- Pembatasan menu dan halaman di web hanya untuk kenyamanan; hak akses ditegakkan API.
- `AGENTS.md` dibuat otomatis oleh `next dev`. Isinya tidak mengalahkan [CLAUDE.md](../CLAUDE.md).
