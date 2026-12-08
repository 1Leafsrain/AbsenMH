'use client';

import { Download, RefreshCw, Search } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { StudentPicker } from '@/components/people-picker';
import { ConfirmButton, Field, Form, Panel, Select, Status, TextArea } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';
import { FACE_ID, TEACHER_ATTENDANCE } from '@/lib/features';
import { cardList, datedName } from '@/lib/card-files';
import type { SchoolClass, Teacher } from '@/lib/types';
import { download } from '@/lib/xlsx';

export interface Credential {
  id: string;
  kind: 'RFID_CARD' | 'FACE_REF';
  identifier: string;
  status: 'ACTIVE' | 'BLOCKED';
  consentRecordedAt: string | null;
  consentNote: string | null;
  createdAt: string;
  student: { id: string; fullName: string; studentNumber: string; className: string | null } | null;
  teacher: { id: string; fullName: string; employeeNumber: string } | null;
}
export interface CredentialSummary {
  total: number;
  cards: number;
  faces: number;
  active: number;
  blocked: number;
  facesWithoutConsent: number;
  studentsWithoutCard: number;
}

const PAGE_SIZES = ['25', '50', '100'];
const dateOf = (value: string) => new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });

/** Text typed into the search box, passed on once typing pauses so each key press is not a request. */
function useSettled(value: string, wait = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value.trim()), wait);
    return () => clearTimeout(timer);
  }, [value, wait]);
  return settled;
}

export function SummaryLine({ summary }: { summary: CredentialSummary }) {
  return (
    <p className="flex flex-wrap gap-2 text-sm">
      <Badge variant="secondary">Total {summary.total}</Badge>
      <Badge variant="secondary">Kartu RFID {summary.cards}</Badge>
      {FACE_ID && summary.faces > 0 && <Badge variant="secondary">Referensi wajah {summary.faces}</Badge>}
      <Badge variant={summary.blocked ? 'destructive' : 'outline'}>Diblokir {summary.blocked}</Badge>
      {FACE_ID && summary.facesWithoutConsent > 0 && <Badge variant="destructive">Wajah tanpa persetujuan {summary.facesWithoutConsent}</Badge>}
      <Badge variant={summary.studentsWithoutCard ? 'destructive' : 'outline'}>Siswa aktif tanpa kartu aktif {summary.studentsWithoutCard}</Badge>
    </p>
  );
}

/** Every card and face reference of the school, searched and paged on the server so the list stays fast with thousands. */
export function CredentialsTable({ version, onChange }: { version: number; onChange: () => void }) {
  const [typed, setTyped] = useState('');
  const q = useSettled(typed);
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const [holder, setHolder] = useState('');
  const [classId, setClassId] = useState('');
  const [limit, setLimit] = useState('50');
  const classes = useApi<SchoolClass[]>('/classes');
  const current = classes.data?.filter((row) => row.academicYear.isActive);
  const choices = current?.length ? current : classes.data;

  const chosen = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(kind ? { kind } : {}),
    ...(status ? { status } : {}),
    ...(holder ? { holder } : {}),
    ...(classId && holder !== 'TEACHER' ? { classId } : {}),
  }).toString();
  const filters = `limit=${limit}${chosen ? `&${chosen}` : ''}`;
  // Going back a page needs the cursors of the pages before it; new filters start again from the first page.
  const [paging, setPaging] = useState<{ filters: string; cursors: string[] }>({ filters, cursors: [] });
  const cursors = paging.filters === filters ? paging.cursors : [];
  const cursor = cursors.at(-1);
  const rows = useApi<Credential[]>(`/credentials?${filters}${cursor ? `&cursor=${cursor}` : ''}`);
  const { reload } = rows;
  // A card registered elsewhere on the page shows up without losing the filters.
  useEffect(() => {
    if (version) reload();
  }, [version, reload]);
  const [consenting, setConsenting] = useState<string>();
  const [failure, setFailure] = useState<{ id: string; message: string }>();
  const [notice, setNotice] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const filtered = Boolean(q || kind || status || holder || classId);

  function reset() {
    setTyped('');
    setKind('');
    setStatus('');
    setHolder('');
    setClassId('');
  }

  async function exportAll() {
    setExporting(true);
    setExportError('');
    try {
      const { data } = await api<Credential[]>(`/credentials/export${chosen ? `?${chosen}` : ''}`);
      const lines = data.map((row) => ({
        number: row.student?.studentNumber ?? row.teacher?.employeeNumber ?? '',
        fullName: row.student?.fullName ?? row.teacher?.fullName ?? '',
        holder: row.student ? ('Siswa' as const) : ('Guru' as const),
        className: row.student?.className ?? null,
        cardNumber: row.identifier,
        status: row.status === 'ACTIVE' ? 'Aktif' : 'Diblokir',
      }));
      download(cardList(lines), datedName('daftar-kartu'));
    } catch (error) {
      setExportError((error as Error).message);
    }
    setExporting(false);
  }

  async function act(credential: Credential, run: () => Promise<unknown>) {
    setFailure(undefined);
    setNotice('');
    try {
      await run();
      rows.reload();
      onChange();
    } catch (error) {
      setFailure({ id: credential.id, message: (error as Error).message });
    }
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="sm:col-span-2 lg:col-span-3 xl:col-span-2">
          <Field label="Cari nama, NIS/NIP, atau nomor kartu" type="search" value={typed} onChange={(event) => setTyped(event.target.value)} maxLength={100} autoComplete="off" />
        </div>
        <Select label="Jenis" value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="">Semua</option>
          <option value="RFID_CARD">Kartu RFID</option>
          {FACE_ID && <option value="FACE_REF">Referensi wajah</option>}
        </Select>
        <Select label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Semua</option>
          <option value="ACTIVE">Aktif</option>
          <option value="BLOCKED">Diblokir</option>
        </Select>
        <Select label="Pemilik" value={holder} onChange={(event) => setHolder(event.target.value)}>
          <option value="">{TEACHER_ATTENDANCE ? 'Siswa dan guru' : 'Semua'}</option>
          <option value="STUDENT">Siswa</option>
          {TEACHER_ATTENDANCE && <option value="TEACHER">Guru</option>}
        </Select>
        <Select label="Kelas siswa" value={classId} onChange={(event) => setClassId(event.target.value)} disabled={holder === 'TEACHER'}>
          <option value="">Semua kelas</option>
          {choices?.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </Select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {filtered && <Button type="button" size="sm" variant="ghost" onClick={reset}>Hapus filter</Button>}
        <Button type="button" size="sm" variant="outline" onClick={rows.reload}>
          <RefreshCw aria-hidden /> Segarkan
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={exportAll} disabled={exporting}>
          <Download aria-hidden /> {exporting ? 'Menyiapkan...' : filtered ? 'Unduh hasil filter (Excel)' : 'Unduh semua (Excel)'}
        </Button>
        {typed.trim() !== q && <span className="flex items-center gap-1 text-xs text-muted-foreground"><Search aria-hidden className="size-3" /> Mencari...</span>}
      </div>

      {exportError && <p role="alert" className="text-sm text-destructive">{exportError}</p>}
      {notice && <p role="status" className="text-sm font-semibold text-green-700">{notice}</p>}
      <Status
        loading={rows.loading}
        error={rows.error ?? classes.error}
        empty={rows.data?.length === 0 ? (filtered ? 'Tidak ada kartu yang cocok dengan pencarian atau filter ini.' : 'Belum ada kartu terdaftar.') : undefined}
      />
      {!!rows.data?.length && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Pemilik</TableHead>
              <TableHead>NIS / NIP</TableHead>
              <TableHead>Kelas</TableHead>
              <TableHead>Nomor kartu / referensi</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Didaftarkan</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.data.map((credential) => {
              const face = credential.kind === 'FACE_REF';
              return (
                <Fragment key={credential.id}>
                  <TableRow>
                    <TableCell>
                      <span className="font-medium">{credential.student?.fullName ?? credential.teacher?.fullName}</span>
                      <span className="block text-xs text-muted-foreground">{credential.student ? 'Siswa' : 'Guru'}</span>
                    </TableCell>
                    <TableCell>{credential.student?.studentNumber ?? credential.teacher?.employeeNumber}</TableCell>
                    <TableCell>{credential.student ? (credential.student.className ?? <i className="text-muted-foreground">belum ada</i>) : '-'}</TableCell>
                    <TableCell>
                      <span className="font-mono text-xs">{credential.identifier}</span>
                      <span className="block text-xs text-muted-foreground">{face ? 'Referensi wajah (simulasi)' : 'Kartu RFID'}</span>
                    </TableCell>
                    <TableCell>
                      <span className="flex flex-wrap gap-1">
                        <Badge variant={credential.status === 'ACTIVE' ? 'default' : 'destructive'}>{credential.status === 'ACTIVE' ? 'Aktif' : 'Diblokir'}</Badge>
                        {face && <Badge variant={credential.consentRecordedAt ? 'outline' : 'destructive'}>{credential.consentRecordedAt ? 'Persetujuan tercatat' : 'Belum ada persetujuan'}</Badge>}
                      </span>
                    </TableCell>
                    <TableCell>{dateOf(credential.createdAt)}</TableCell>
                    <TableCell>
                      <span className="flex flex-wrap items-center justify-end gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => act(credential, () => api(`/credentials/${credential.id}/${credential.status === 'ACTIVE' ? 'block' : 'unblock'}`, { method: 'POST', body: {} }))}
                        >
                          {credential.status === 'ACTIVE' ? 'Blokir' : 'Buka blokir'}
                        </Button>
                        {!face && credential.student && credential.status === 'ACTIVE' && (
                          <ConfirmButton
                            label="Ganti kartu"
                            yes="Ya, ganti"
                            onConfirm={() =>
                              act(credential, async () => {
                                const { data } = await api<{ identifier: string | null }>(`/credentials/${credential.id}/replace`, { method: 'POST', body: {} });
                                setNotice(`Kartu ${credential.identifier} diblokir. Nomor kartu baru untuk ${credential.student!.fullName}: ${data.identifier}.`);
                              })
                            }
                          />
                        )}
                        {face &&
                          (credential.consentRecordedAt ? (
                            <ConfirmButton
                              label="Cabut persetujuan"
                              yes="Ya, cabut"
                              onConfirm={() => act(credential, () => api(`/credentials/${credential.id}/withdraw-consent`, { method: 'POST', body: {} }))}
                            />
                          ) : (
                            <Button type="button" size="sm" variant="outline" aria-expanded={consenting === credential.id} onClick={() => setConsenting(consenting === credential.id ? undefined : credential.id)}>
                              Catat persetujuan
                            </Button>
                          ))}
                      </span>
                      {failure?.id === credential.id && <span role="alert" className="block text-right text-xs text-destructive">{failure.message}</span>}
                    </TableCell>
                  </TableRow>
                  {(consenting === credential.id || (face && credential.consentNote)) && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={7} className="whitespace-normal">
                        {credential.consentNote && <p className="text-xs text-muted-foreground">Catatan persetujuan: {credential.consentNote}</p>}
                        {consenting === credential.id && (
                          <Form
                            submit="Simpan persetujuan"
                            onSubmit={async ({ note }) => {
                              await api(`/credentials/${credential.id}/consent`, { method: 'POST', body: { note } });
                              setConsenting(undefined);
                              rows.reload();
                              onChange();
                            }}
                          >
                            <TextArea label="Siapa yang menyetujui, kapan, dan lewat apa (surat atau formulir). Jangan menempel berkas atau foto di sini." name="note" required maxLength={300} rows={2} />
                          </Form>
                        )}
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button type="button" size="sm" variant="outline" disabled={!cursors.length} onClick={() => setPaging({ filters, cursors: cursors.slice(0, -1) })}>
          Sebelumnya
        </Button>
        <span className="px-1 text-muted-foreground">Halaman {cursors.length + 1}</span>
        <Button type="button" size="sm" variant="outline" disabled={!rows.nextCursor} onClick={() => rows.nextCursor && setPaging({ filters, cursors: [...cursors, rows.nextCursor] })}>
          Berikutnya
        </Button>
        <label className="ml-auto flex items-center gap-2 text-muted-foreground">
          Per halaman
          <select className="h-8 rounded-lg border border-input bg-card px-2 text-sm text-foreground" value={limit} onChange={(event) => setLimit(event.target.value)}>
            {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}

export function RegisterCredential({ onDone }: { onDone: (message: string) => void }) {
  const teachers = useApi<Teacher[]>(TEACHER_ATTENDANCE ? '/teachers' : null);
  const [holder, setHolder] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const [student, setStudent] = useState<{ id: string; fullName: string; studentNumber: string } | null>(null);
  const [kind, setKind] = useState<'RFID_CARD' | 'FACE_REF'>('RFID_CARD');

  return (
    <Panel title="Daftarkan manual">
      <p className="mb-3 text-sm text-muted-foreground">
        Nomor kartu siswa dibuat otomatis. Formulir ini untuk {TEACHER_ATTENDANCE ? 'kartu guru, ' : ''}{FACE_ID ? 'referensi wajah, ' : ''}kartu siswa yang nomornya sudah tercetak dari pabrik.
      </p>
      <Form
        submit="Daftarkan"
        onSubmit={async ({ identifier, teacherId }) => {
          if (holder === 'STUDENT' && !student) throw new Error('Pilih siswa terlebih dahulu.');
          if (holder === 'TEACHER' && !teacherId) throw new Error('Pilih guru terlebih dahulu.');
          const { data } = await api<{ identifier: string }>('/credentials', {
            method: 'POST',
            body: { kind, identifier, ...(holder === 'STUDENT' ? { studentId: student!.id } : { teacherId }) },
          });
          const owner = holder === 'STUDENT' ? student!.fullName : (teachers.data?.find((row) => row.id === teacherId)?.fullName ?? 'guru');
          setStudent(null);
          onDone(`${kind === 'RFID_CARD' ? 'Kartu' : 'Referensi'} ${data.identifier} terdaftar untuk ${owner}.`);
        }}
      >
        <Select label="Jenis" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
          <option value="RFID_CARD">Kartu RFID</option>
          {FACE_ID && <option value="FACE_REF">Referensi wajah (simulasi)</option>}
        </Select>
        <Field
          label={kind === 'RFID_CARD' ? 'Nomor kartu (A-F, 0-9; 4-20 karakter)' : 'Referensi (huruf, angka, - dan _)'}
          name="identifier"
          required
          maxLength={64}
          autoComplete="off"
        />
        {TEACHER_ATTENDANCE && (
          <Select label="Pemilik" value={holder} onChange={(event) => setHolder(event.target.value as typeof holder)}>
            <option value="STUDENT">Siswa</option>
            <option value="TEACHER">Guru</option>
          </Select>
        )}
        {holder === 'TEACHER' ? (
          <Select label="Guru" name="teacherId" defaultValue="">
            <option value="" disabled>Pilih guru</option>
            {teachers.data?.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName} ({teacher.employeeNumber})</option>)}
          </Select>
        ) : (
          <StudentPicker picked={student} onPick={setStudent} />
        )}
      </Form>
      {kind === 'FACE_REF' && (
        <p className="mt-3 text-xs text-muted-foreground">
          Yang disimpan hanya kode referensi dari terminal. Foto dan data wajah tidak pernah disimpan di sini. Referensi baru bekerja setelah persetujuan wali tercatat.
        </p>
      )}
    </Panel>
  );
}
