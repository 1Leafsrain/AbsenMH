'use client';

import { useParams } from 'next/navigation';
import { useSession } from '@/components/app-shell';
import { FileField } from '@/components/files';
import { GuardianContacts } from '@/components/guardian-contacts';
import { StudentPhoto } from '@/components/student-card';
import { ConfirmButton, Field, Form, PageTitle, Panel, Select, Status } from '@/components/ui-kit';
import { api, useApi } from '@/lib/api';
import { type Guardian, type SchoolClass, type Student, statusLabel } from '@/lib/types';

export default function StudentDetail() {
  const { id } = useParams<{ id: string }>();
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  const student = useApi<Student>(`/students/${id}`);
  const guardians = useApi<Guardian[]>(`/students/${id}/guardians`);
  const classes = useApi<SchoolClass[]>(admin ? '/classes' : null);

  if (!student.data) return <Status loading={student.loading} error={student.error} />;
  const data = student.data;

  return (
    <>
      <PageTitle title={data.fullName} description={`NIS ${data.studentNumber} · ${data.currentClass?.name ?? 'Belum ada kelas'} · ${statusLabel[data.status]}`} />
      <Panel title="Foto">
        <div className="flex flex-wrap items-start gap-4">
          <StudentPhoto student={data} />
          {admin && (
            <div className="grid gap-2">
              <Form
                key={`upload-${data.photoFileId}`}
                submit="Simpan foto"
                onSubmit={async ({ fileId }) => {
                  await api(`/students/${id}/photo`, { method: 'PUT', body: { fileId } });
                  student.reload();
                }}
              >
                <FileField label={data.photoFileId ? 'Ganti foto' : 'Unggah foto'} name="fileId" purpose="STUDENT_PHOTO" image required />
              </Form>
              {data.photoFileId && (
                <ConfirmButton
                  key={`remove-${data.photoFileId}`}
                  label="Hapus foto"
                  onConfirm={async () => {
                    await api(`/students/${id}/photo`, { method: 'PUT', body: { fileId: null } });
                    student.reload();
                  }}
                />
              )}
            </div>
          )}
        </div>
      </Panel>
      <Panel title="Orang tua / wali">
        <GuardianContacts guardians={guardians} />
      </Panel>
      {admin && (
        <>
          <Panel title="Tambah wali">
            <Form
              submit="Simpan wali"
              onSubmit={async ({ email, password, ...values }) => {
                if (!email !== !password) throw new Error('Isi email dan kata sandi bersamaan, atau kosongkan keduanya.');
                await api(`/students/${id}/guardians`, {
                  method: 'POST',
                  body: { ...values, ...(email ? { account: { email, password } } : {}) },
                });
                guardians.reload();
              }}
            >
              <Field label="Nama wali" name="fullName" required />
              <Select label="Hubungan" name="relationship" required>
                <option value="FATHER">Ayah</option>
                <option value="MOTHER">Ibu</option>
                <option value="OTHER">Wali lain</option>
              </Select>
              <Field label="Telepon (opsional)" name="phone" type="tel" />
              <span />
              <Field label="Email akun (opsional)" name="email" type="email" autoComplete="off" />
              <Field label="Kata sandi awal (min. 10)" name="password" type="password" autoComplete="new-password" minLength={10} />
            </Form>
          </Panel>
          <Panel title="Tempatkan di kelas">
            <Form
              submit="Pindahkan"
              onSubmit={async ({ classId }) => {
                await api(`/classes/${classId}/students`, { method: 'POST', body: { studentId: id } });
                student.reload();
              }}
            >
              <Select label="Kelas" name="classId" required>
                <option value="">Pilih kelas</option>
                {classes.data?.map((item) => (
                  <option key={item.id} value={item.id}>{item.name} ({item.academicYear.name})</option>
                ))}
              </Select>
            </Form>
          </Panel>
          <Panel title="Ubah data">
            <Form
              submit="Simpan perubahan"
              onSubmit={async (values) => {
                await api(`/students/${id}`, { method: 'PATCH', body: values });
                student.reload();
              }}
            >
              <Field label="Nama lengkap" name="fullName" defaultValue={data.fullName} required />
              <Select label="Status" name="status" defaultValue={data.status}>
                {(['ACTIVE', 'GRADUATED', 'TRANSFERRED', 'INACTIVE'] as const).map((value) => (
                  <option key={value} value={value}>{statusLabel[value]}</option>
                ))}
              </Select>
            </Form>
          </Panel>
        </>
      )}
    </>
  );
}
