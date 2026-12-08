'use client';

import { Plus, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { type CredentialSummary, CredentialsTable, RegisterCredential, SummaryLine } from '@/components/credentials';
import { PageTitle, Panel, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';

export default function Cards() {
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  if (!admin) return <Status error="Halaman ini hanya untuk admin sekolah." />;
  return <CardsPage />;
}

function CardsPage() {
  const summary = useApi<CredentialSummary>('/credentials/summary');
  const [adding, setAdding] = useState(false);
  const [version, setVersion] = useState(0);
  const [done, setDone] = useState('');
  const [issuing, setIssuing] = useState(false);
  const [issueError, setIssueError] = useState('');
  const missing = summary.data?.studentsWithoutCard ?? 0;

  function changed() {
    summary.reload();
  }

  async function issueMissing() {
    setIssuing(true);
    setIssueError('');
    setDone('');
    try {
      const { data } = await api<{ issued: number }>('/credentials/issue-missing', { method: 'POST', body: {} });
      setDone(`${data.issued} nomor kartu siswa dibuat.`);
      setVersion((value) => value + 1);
      changed();
    } catch (error) {
      setIssueError((error as Error).message);
    }
    setIssuing(false);
  }

  return (
    <>
      <PageTitle
        title="Kartu & Referensi Wajah"
        description="Nomor kartu RFID siswa dibuat otomatis saat siswa ditambahkan atau diimpor dari Excel. Daftar diambil per halaman dari server, jadi tetap cepat walau kartunya ribuan."
      />
      <div className="flex flex-wrap items-center gap-2">
        {missing > 0 && (
          <Button type="button" onClick={issueMissing} disabled={issuing}>
            <Sparkles aria-hidden /> {issuing ? 'Membuat...' : `Buat nomor kartu untuk ${missing} siswa yang belum punya`}
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => { setAdding(!adding); setDone(''); }} aria-expanded={adding}>
          {adding ? <X aria-hidden /> : <Plus aria-hidden />} {adding ? 'Tutup formulir' : 'Daftarkan manual'}
        </Button>
        <a href="/siswa" className="text-sm font-semibold text-primary underline underline-offset-2">Impor siswa dari Excel</a>
        <a href="/m/perangkat" className="text-sm font-semibold text-primary underline underline-offset-2">Perangkat dan simulator ketukan</a>
      </div>
      {issueError && <p role="alert" className="text-sm text-destructive">{issueError}</p>}
      {done && <p role="status" className="text-sm font-semibold text-green-700">{done}</p>}
      {adding && (
        <RegisterCredential
          onDone={(message) => {
            setDone(message);
            setVersion((value) => value + 1);
            changed();
          }}
        />
      )}
      <Panel title="Daftar kartu">
        <div className="grid gap-4">
          <Status error={summary.error} />
          {summary.data && <SummaryLine summary={summary.data} />}
          <CredentialsTable version={version} onChange={changed} />
        </div>
      </Panel>
    </>
  );
}
