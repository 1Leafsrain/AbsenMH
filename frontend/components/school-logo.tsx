import { GraduationCap } from 'lucide-react';
import { branding } from '@/lib/branding';

export function SchoolLogo({ code }: { code?: string }) {
  const logo = code ? branding[code]?.logo : undefined;
  if (logo) {
    // eslint-disable-next-line @next/next/no-img-element -- small local artwork, no optimisation needed
    return <img src={logo} alt="" className="size-12 shrink-0 object-contain" />;
  }
  return (
    <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full border-2 border-gold bg-white/10 text-gold">
      <GraduationCap className="size-6" />
    </span>
  );
}
