'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useApi } from '@/lib/api';
import type { Student } from '@/lib/types';

/** Finds a student by name or number; the choice is reported as an id. */
export function StudentPicker({ label = 'Siswa', onPick, picked }: { label?: string; onPick: (student: { id: string; fullName: string; studentNumber: string } | null) => void; picked: { fullName: string; studentNumber: string } | null }) {
  const [query, setQuery] = useState('');
  const search = query.trim().length >= 2 ? `/students?limit=8&q=${encodeURIComponent(query.trim())}` : null;
  const found = useApi<Student[]>(search);

  if (picked) {
    return (
      <div className="grid gap-1.5 sm:col-span-2">
        <Label>{label}</Label>
        <p className="flex items-center gap-3 text-sm">
          <b>{picked.fullName}</b> <span className="text-muted-foreground">{picked.studentNumber}</span>
          <button type="button" className="text-primary underline underline-offset-2" onClick={() => onPick(null)}>Ganti</button>
        </p>
      </div>
    );
  }
  return (
    <div className="grid gap-1.5 sm:col-span-2">
      <Label htmlFor="student-picker">{label}</Label>
      <Input id="student-picker" type="search" placeholder="Ketik nama atau NIS (min. 2 huruf)" value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" />
      {found.error && <p role="alert" className="text-xs text-destructive">{found.error}</p>}
      {found.data?.length === 0 && <p className="text-xs text-muted-foreground">Tidak ditemukan.</p>}
      <ul className="grid gap-1 text-sm">
        {found.data?.map((student) => (
          <li key={student.id}>
            <button type="button" className="w-full rounded-md border bg-card px-2 py-1 text-left hover:bg-muted" onClick={() => onPick(student)}>
              {student.fullName} <span className="text-muted-foreground">{student.studentNumber}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
