'use client';

import type { ComponentProps } from 'react';
import { useSession } from '@/components/app-shell';
import { Banner } from '@/components/dashboard-ui';
import { branding } from '@/lib/branding';

/** Banner filled in with the signed-in user and the active school. */
export function WelcomeBanner({
  variant,
  greeting = 'Selamat Datang,',
  name,
  motto,
}: Partial<ComponentProps<typeof Banner>>) {
  const { me, school } = useSession();
  const role = me.membership?.role;
  const image = role && school ? branding[school.code]?.banner?.[role] : undefined;
  return (
    <Banner
      variant={variant ?? 'student'}
      greeting={greeting}
      name={name ?? `${me.fullName}!`}
      motto={motto ?? school?.motto}
      image={image}
    />
  );
}
