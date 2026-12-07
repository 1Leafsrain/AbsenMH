'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { formatDate } from '@/components/bulletin';
import { StudentPicker } from '@/components/people-picker';
import { Field, Form, PageTitle, Panel, Select, Status, TextArea } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, useApi } from '@/lib/api';

type Severity = 'LIGHT' | 'MEDIUM' | 'HEAVY';
type State = 'OPEN' | 'RESOLVED' | 'DISMISSED';

interface Violation {
  id: string;
  category: string;
  title: string;
  description: string | null;
  severity: Severity;
  points: number;
  date: string;
  status: State;
  closeNote: string | null;
  reportedBy: string | null;
  mine: boolean;
  student: { id: string; fullName: string; studentNumber: string };
}
interface Summary {
  student: { id: string; fullName: string; studentNumber: string } | null;
  points: number;
  count: number;
}

const severityText: Record<Severity, string> = { LIGHT: 'Ringan', MEDIUM: 'Sedang', HEAVY: 'Berat' };
const stateText: Record<State, string> = { OPEN: 'Terbuka', RESOLVED: 'Selesai', DISMISSED: 'Dibatalkan (keliru)' };
const categories = ['Disiplin', 'Seragam dan penampilan', 'Kehadiran', 'Etika dan sopan santun', 'Kekerasan atau perundungan', 'Barang terlarang', 'Lainnya'];
const todayLocal = () => new Intl.DateTimeFormat('en-CA').format(new Date());

export default function Violations() {
  const role = useSession().me.membership?.role;
  const staff = role === 'SCHOOL_ADMIN' || role === 'TEACHER';
  const [state, setState] = useState('');
  const list = useApi<Violation[]>(role ? `/violations?limit=100${state ? `&status=${state}` : ''}` : null);
  const summary = useApi<Summary[]>(role ? '/violations/summary' : null);
  if (!role) return <Status error="Anda tidak memiliki akses ke halaman ini." />;
  const reload = () => {
    list.reload();
    summary.reload();
  };

  return (
    <>
      <PageTitle
        title="Pelanggaran Siswa"
        description={staff ? 'Catat pelanggaran, tutup bila sudah dibina. Catatan tidak dihapus; yang keliru dibatalkan oleh admin dengan alasan.' : 'Catatan pelanggaran dan pembinaannya. Hubungi wali kelas bila ada yang ingin ditanyakan.'}
      />
      {staff && <Report onSaved={reload} />}

      <Panel title="Poin per siswa">
        <Status loading={summary.loading} error={summary.error} empty={summary.data?.length === 0 ? 'Belum ada catatan pelanggaran.' : undefined} />
        <ul className="grid gap-1 text-sm">
          {summary.data?.map((row) => (
            <li key={row.student?.id} className="flex flex-wrap items-center gap-x-3 rounded-md border px-3 py-1.5">
              <span className="min-w-44 flex-1">{row.student?.fullName} <span className="text-muted-foreground">{row.student?.studentNumber}</span></span>
              <span>{row.count} catatan</span>
              <Badge variant={row.points >= 50 ? 'destructive' : 'secondary'}>{row.points} poin</Badge>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="w-56">
        <Select label="Status" value={state} onChange={(event) => setState(event.target.value)}>
          <option value="">Semua</option>
          {(Object.keys(stateText) as State[]).filter((value) => staff || value !== 'DISMISSED').map((value) => <option key={value} value={value}>{stateText[value]}</option>)}
        </Select>
      </div>
      <Status loading={list.loading} error={list.error} empty={list.data?.length === 0 ? 'Tidak ada catatan.' : undefined} />
      <ul className="grid gap-3">
        {list.data?.map((item) => (
          <li key={item.id} className="grid gap-2 rounded-xl border bg-card p-4 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{item.student.fullName}</span>
              <span className="text-muted-foreground">{item.student.studentNumber}</span>
              <Badge variant={item.severity === 'HEAVY' ? 'destructive' : 'secondary'}>{severityText[item.severity]} · {item.points} poin</Badge>
              <Badge variant={item.status === 'OPEN' ? 'default' : 'secondary'} className="ml-auto">{stateText[item.status]}</Badge>
            </p>
            <p><b>{item.title}</b> · {item.category} · {formatDate(item.date, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
            {item.description && <p className="break-words whitespace-pre-line">{item.description}</p>}
            {item.reportedBy && <p className="text-xs text-muted-foreground">Dicatat oleh {item.reportedBy}{item.mine ? ' (Anda)' : ''}</p>}
            {item.closeNote && <p className="text-muted-foreground">Catatan penutupan: {item.closeNote}</p>}
            {staff && item.status === 'OPEN' && <Close id={item.id} admin={role === 'SCHOOL_ADMIN'} onDone={reload} />}
          </li>
        ))}
      </ul>
    </>
  );
}

function Report({ onSaved }: { onSaved: () => void }) {
  const [student, setStudent] = useState<{ id: string; fullName: string; studentNumber: string } | null>(null);
  return (
    <Panel title="Catat pelanggaran">
      <Form
        submit="Simpan catatan"
        onSubmit={async ({ category, title, description, severity, points, date }) => {
          if (!student) throw new Error('Pilih siswa terlebih dahulu.');
          await api('/violations', {
            method: 'POST',
            body: { studentId: student.id, category, title, ...(description ? { description } : {}), severity, points: Number(points), date },
          });
          setStudent(null);
          onSaved();
        }}
      >
        <StudentPicker picked={student} onPick={setStudent} />
        <Field label="Kategori" name="category" list="violation-categories" required maxLength={60} defaultValue={categories[0]} />
        <datalist id="violation-categories">{categories.map((name) => <option key={name} value={name} />)}</datalist>
        <Field label="Judul singkat" name="title" required maxLength={150} />
        <Select label="Tingkat" name="severity" defaultValue="LIGHT">
          {(Object.keys(severityText) as Severity[]).map((value) => <option key={value} value={value}>{severityText[value]}</option>)}
        </Select>
        <Field label="Poin (1-100)" name="points" type="number" min={1} max={100} defaultValue={5} required />
        <Field label="Tanggal kejadian" name="date" type="date" max={todayLocal()} defaultValue={todayLocal()} required />
        <TextArea label="Uraian (opsional): fakta saja, tanpa menyimpulkan" name="description" maxLength={2000} rows={3} />
      </Form>
    </Panel>
  );
}

/** Closing is for the homeroom teacher or an administrator; the server decides who may. */
function Close({ id, admin, onDone }: { id: string; admin: boolean; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function close(action: 'resolve' | 'dismiss') {
    setBusy(true);
    setError('');
    try {
      await api(`/violations/${id}/${action}`, { method: 'POST', body: { note: note.trim() } });
      onDone();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input aria-label="Catatan penutupan" placeholder="Catatan pembinaan atau alasan" maxLength={500} className="max-w-xs" value={note} onChange={(event) => setNote(event.target.value)} />
      <Button type="button" size="sm" disabled={busy || !note.trim()} onClick={() => close('resolve')}>Tandai selesai</Button>
      {admin && <Button type="button" size="sm" variant="outline" disabled={busy || !note.trim()} onClick={() => close('dismiss')}>Batalkan (keliru)</Button>}
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
    </div>
  );
}
