'use client';

// Choosing, showing and downloading uploaded files.
import { Download, Paperclip } from 'lucide-react';
import { type ChangeEvent, useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { type FileInfo, type FilePurpose, fileUrl, uploadFile } from '@/lib/api';

const accepts: Record<FilePurpose, string> = {
  STUDENT_PHOTO: '.png,.jpg,.jpeg,.webp',
  ATTACHMENT: '.pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.pptx,.txt,.csv',
  SUBMISSION: '.pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.pptx,.txt,.csv',
  PAYMENT_PROOF: '.pdf,.png,.jpg,.jpeg,.webp',
  LEAVE_NOTE: '.pdf,.png,.jpg,.jpeg,.webp',
};
const images = '.png,.jpg,.jpeg,.webp';

/**
 * Uploads as soon as a file is chosen and puts the id in a hidden field, so it works inside <Form>.
 * Resetting the form brings back the file the record already had.
 */
export function FileField({
  label,
  name,
  purpose,
  current,
  image,
  required,
}: {
  label: string;
  name: string;
  purpose: FilePurpose;
  current?: FileInfo | null;
  image?: boolean;
  required?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState(current ?? null);
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});

  useEffect(() => {
    const form = input.current?.form;
    const reset = () => {
      setFile(current ?? null);
      setState({});
    };
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, [current]);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const field = event.target;
    const chosen = field.files?.[0];
    if (!chosen) return;
    // Blocks submitting until the upload has finished.
    field.setCustomValidity('Tunggu sampai unggahan selesai.');
    setState({ busy: true });
    try {
      setFile(await uploadFile(chosen, purpose));
      setState({});
    } catch (failure) {
      setState({ error: (failure as Error).message });
      field.value = '';
    }
    field.setCustomValidity('');
  }

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <input
        ref={input}
        id={id}
        type="file"
        accept={image ? images : accepts[purpose]}
        required={required && !file}
        onChange={choose}
        className="text-sm file:mr-3 file:rounded-lg file:border file:border-input file:bg-card file:px-3 file:py-1 file:text-sm file:font-medium"
      />
      {file && <input type="hidden" name={name} value={file.id} />}
      {file && (
        <p className="flex flex-wrap items-center gap-2 text-xs">
          <Paperclip aria-hidden className="size-3.5" />
          <span className="break-all">{file.name}</span>
          <Button type="button" size="sm" variant="ghost" onClick={() => { setFile(null); if (input.current) input.current.value = ''; }}>
            Lepas
          </Button>
        </p>
      )}
      {state.busy && <p className="text-xs text-muted-foreground">Mengunggah...</p>}
      {state.error && <p role="alert" className="text-xs text-destructive">{state.error}</p>}
      <p className="text-xs text-muted-foreground">Maksimal 5 MB.</p>
    </div>
  );
}

export function FileLink({ id, name }: { id: string; name: string }) {
  return (
    <a href={fileUrl(id)} download={name} className="inline-flex items-center gap-1.5 text-sm font-semibold break-all text-primary hover:underline">
      <Download aria-hidden className="size-4 shrink-0" /> {name}
    </a>
  );
}

export function Attachments({ image, attachment }: { image?: FileInfo | null; attachment?: FileInfo | null }) {
  return (
    <>
      {image && (
        // eslint-disable-next-line @next/next/no-img-element -- served by the API with the session cookie
        <img src={fileUrl(image.id)} alt="" className="mt-2 max-h-72 w-auto max-w-full rounded-lg object-contain" />
      )}
      {attachment && (
        <p className="mt-2">
          <FileLink id={attachment.id} name={attachment.name} />
        </p>
      )}
    </>
  );
}
