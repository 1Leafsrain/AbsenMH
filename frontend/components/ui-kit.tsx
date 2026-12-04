'use client';

import { type ComponentProps, type FormEvent, type ReactNode, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function PageTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
    </div>
  );
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function Status({ loading, error, empty }: { loading?: boolean; error?: string; empty?: string }) {
  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>;
  if (loading) return <p className="text-sm text-muted-foreground">Memuat...</p>;
  if (empty) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return null;
}

export function Field({ label, ...props }: { label: string } & ComponentProps<typeof Input>) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...props} />
    </div>
  );
}

export function Select({ label, children, ...props }: { label: string } & ComponentProps<'select'>) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select id={id} className="h-8 rounded-lg border border-input bg-background px-2 text-sm" {...props}>
        {children}
      </select>
    </div>
  );
}

/** Collects named fields; empty values are left out. Keeps input when saving fails. */
export function Form({
  submit,
  onSubmit,
  children,
}: {
  submit: string;
  onSubmit: (values: Record<string, string>) => Promise<unknown>;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(
      [...new FormData(form)].map(([key, value]) => [key, String(value)]).filter(([, value]) => value !== ''),
    );
    setBusy(true);
    setError('');
    try {
      await onSubmit(values);
      form.reset();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handle} className="grid gap-3 sm:grid-cols-2">
      {children}
      <div className="flex flex-col gap-2 sm:col-span-2">
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={busy} className="w-fit">
          {busy ? 'Menyimpan...' : submit}
        </Button>
      </div>
    </form>
  );
}
