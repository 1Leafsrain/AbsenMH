'use client';

import { useParams } from 'next/navigation';
import { ResourcePage } from '@/components/resource-page';
import { Status } from '@/components/ui-kit';
import { resourcePages } from '@/lib/resource-defs';

export default function Module() {
  const { slug } = useParams<{ slug: string }>();
  if (!Object.hasOwn(resourcePages, slug)) return <Status error="Halaman tidak ditemukan." />;
  return <ResourcePage key={slug} def={resourcePages[slug]} />;
}
