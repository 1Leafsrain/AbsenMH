import { z } from 'zod';

export const id = z.uuid();
export const text = (max = 150) => z.string().trim().min(1).max(max);
export const email = z.string().trim().toLowerCase().pipe(z.email().max(200));
export const newPassword = z.string().min(10, 'Kata sandi minimal 10 karakter.').max(200);
export const date = z.iso.date();
export const account = z.strictObject({ email, password: newPassword });
