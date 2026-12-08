# scripts

Skrip pengembangan dan operasional.

| Skrip | Perintah | Kegunaan |
|---|---|---|
| `setup-env.mjs` | `pnpm setup:env` | Membuat berkas `.env` lokal |
| `reset-local-passwords.mjs` | `pnpm db:reset-passwords [email ...]` | **Hanya lokal.** Mengganti password akun contoh (`.test`) di database lokal menjadi `SEED_PASSWORD` dari `backend/.env`, misalnya setelah memulihkan dump dari komputer lain. Sesi akun itu diakhiri. Menolak database selain localhost dan email selain `.test`; password tidak pernah ditampilkan. |
