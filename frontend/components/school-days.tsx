'use client';

import { useState } from 'react';
import { Panel, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import { weekdays } from '@/lib/school';

/** 1 = Monday ... 7 = Sunday. */
export const dayNames = (days: number[]) => days.map((day) => weekdays[day - 1]).join(', ');

/**
 * The days of the week the school holds lessons. For now the administrator chooses; later this moves to the
 * curriculum or student affairs staff.
 */
export function SchoolDaysPanel() {
  const setting = useApi<{ schoolDays: number[] }>('/settings/school-days');
  return (
    <Panel title="Hari sekolah">
      <p className="mb-3 text-sm text-muted-foreground">
        Pilih hari masuk sekolah. Pada hari lain, ketukan kartu siswa di gerbang tidak mencatat absen masuk, dan siswa tidak bisa absen pelajaran sendiri kecuali wali kelas mencatatnya hadir
        (misalnya hari pengganti). Libur nasional dan libur semester belum ikut dihitung.
      </p>
      <Status loading={setting.loading} error={setting.error} />
      {setting.data && <SchoolDaysForm key={setting.data.schoolDays.join()} saved={setting.data.schoolDays} onSaved={setting.reload} />}
    </Panel>
  );
}

function SchoolDaysForm({ saved, onSaved }: { saved: number[]; onSaved: () => void }) {
  const [days, setDays] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed?: boolean }>();
  const changed = days.join() !== saved.join();

  function toggle(day: number) {
    setMessage(undefined);
    setDays((before) => (before.includes(day) ? before.filter((value) => value !== day) : [...before, day].sort((a, b) => a - b)));
  }

  async function save() {
    setBusy(true);
    setMessage(undefined);
    try {
      await api('/settings/school-days', { method: 'PUT', body: { schoolDays: days } });
      setMessage({ text: `Tersimpan: ${dayNames(days)}.` });
      onSaved();
    } catch (error) {
      setMessage({ text: (error as Error).message, failed: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3">
      <fieldset className="flex flex-wrap gap-1.5">
        <legend className="sr-only">Hari masuk sekolah</legend>
        {weekdays.map((name, index) => (
          <label
            key={name}
            className="cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-semibold has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring"
          >
            <input type="checkbox" className="sr-only" checked={days.includes(index + 1)} onChange={() => toggle(index + 1)} />
            {name}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" className="w-fit" disabled={busy || !changed || days.length === 0} onClick={save}>
          {busy ? 'Menyimpan...' : 'Simpan hari sekolah'}
        </Button>
        {days.length === 0 && <span className="text-sm text-destructive">Pilih paling sedikit satu hari.</span>}
        {message && <span role={message.failed ? 'alert' : 'status'} className={message.failed ? 'text-sm text-destructive' : 'text-sm font-medium text-green-800'}>{message.text}</span>}
      </div>
    </div>
  );
}
