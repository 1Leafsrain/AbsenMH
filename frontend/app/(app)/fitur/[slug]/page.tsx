'use client';

import { Hammer } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Panel } from '@/components/ui-kit';
import { unbuilt } from '@/lib/menu';

export default function NotBuiltYet() {
  const { slug } = useParams<{ slug: string }>();
  return (
    <Panel title={unbuilt[slug] ?? 'Fitur'}>
      <div className="grid justify-items-center gap-2 py-8 text-center">
        <Hammer aria-hidden className="size-10 text-primary" />
        <p className="font-semibold">Fitur ini belum tersedia.</p>
        <Link href="/dashboard" className="text-sm font-semibold text-primary underline">Kembali ke dashboard</Link>
      </div>
    </Panel>
  );
}
